"""Train Raseed's display reader: a small convolutional CTC model that reads the digits on a crop of a scale
or purity-meter display, or on Raseed's own printed figures.

    PYTORCH_ENABLE_MPS_FALLBACK=1 python model/train.py [--steps 12000]

Data is drawn on the fly by synth.py (never the same image twice). Validation uses fixed seeds per display
style, so numbers are comparable across runs. Writes:
    model/out/reader.pt                 best weights
    raseed/ui/app/model/reader.onnx     the model the app runs on the phone (onnxruntime-web)
    results/model_metrics.json          measured accuracy per style, size, speed
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, IterableDataset

sys.path.insert(0, str(Path(__file__).resolve().parent))
import synth  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
N_CLASSES = len(synth.CHARS) + 1


class Reader(nn.Module):
    """1x32x160 crop -> 40 time steps x 12 classes (CTC, class 0 = blank)."""

    def __init__(self):
        super().__init__()

        def blk(i, o, pool=None):
            layers = [nn.Conv2d(i, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU(inplace=True)]
            if pool:
                layers.append(nn.MaxPool2d(pool))
            return layers

        self.cnn = nn.Sequential(
            *blk(1, 32, (2, 2)), *blk(32, 64, (2, 2)), *blk(64, 128), *blk(128, 128, (2, 1)),
            *blk(128, 192), *blk(192, 192, (2, 1)),
            nn.Conv2d(192, 256, (2, 1), bias=False), nn.BatchNorm2d(256), nn.ReLU(inplace=True),
        )
        self.seq = nn.Sequential(
            nn.Conv1d(256, 256, 5, padding=2), nn.BatchNorm1d(256), nn.ReLU(inplace=True), nn.Dropout(0.1),
            nn.Conv1d(256, 256, 5, padding=2), nn.BatchNorm1d(256), nn.ReLU(inplace=True),
            nn.Conv1d(256, N_CLASSES, 1),
        )

    def forward(self, x):
        f = self.cnn(x).squeeze(2)               # B,256,40
        return self.seq(f).permute(0, 2, 1)      # B,40,C logits


class Synthetic(IterableDataset):
    def __init__(self, seed, screens=0.0):
        self.seed, self.screens = seed, screens

    def __iter__(self):
        info = torch.utils.data.get_worker_info()
        rng = random.Random(self.seed * 1000 + (info.id if info else 0) + int(time.time() * 1000) % 100000)
        while True:
            x, lab = synth.sample(rng, self.screens)
            yield torch.from_numpy(x), lab


def collate(batch):
    xs, labs = zip(*batch)
    targets = torch.tensor([c for lab in labs for c in synth.encode(lab)], dtype=torch.long)
    lengths = torch.tensor([len(lab) for lab in labs], dtype=torch.long)
    return torch.stack(xs), targets, lengths, list(labs)


def decode(logits: torch.Tensor):
    """Greedy CTC decode of B,T,C logits -> strings."""
    best = logits.argmax(-1).cpu().numpy()
    out = []
    for row in best:
        s, prev = [], 0
        for k in row:
            if k != prev and k != 0:
                s.append(synth.CHARS[k - 1])
            prev = k
        out.append("".join(s))
    return out


def val_sets(n_each=600):
    """Fixed validation sets, one per display style."""
    sets = {}
    makers = {
        "scale_lcd": lambda r: synth.draw_7seg(r, synth.random_label(r, "weight"), "lcd"),
        "meter_lcd": lambda r: synth.draw_7seg(r, synth.random_label(r, "purity"), "lcd"),
        "led": lambda r: synth.draw_7seg(r, synth.random_label(r, r.choice(["weight", "purity"])), "led"),
        "receipt_print": lambda r: synth.draw_7seg(r, synth.random_label(r, r.choice(["weight", "purity"])), "print", pen=False),
        "receipt_pen_edit": lambda r: synth.draw_7seg(r, synth.random_label(r, r.choice(["weight", "purity"])), "print", pen=True),
        "meter_screen_font": lambda r: synth.draw_font(r, synth.random_label(r, "purity")),
    }
    for k, (name, make) in enumerate(makers.items()):
        rng = random.Random(9000 + k)
        xs, labs = [], []
        for _ in range(n_each):
            img, lab = make(rng)
            xs.append(synth.preprocess(synth.degrade(rng, img)))
            labs.append(lab)
        sets[name] = (torch.from_numpy(np.stack(xs)), labs)
    return sets


def screen_val_set(n=600):
    """Displays framed inside their instrument, half with moire (synth.in_device, synth.moire): the frame catching a
    sliver of bezel or the window's edge. Fixed seed; reported on its own, so the six sets above stay comparable."""
    rng = random.Random(9100)
    xs, labs = [], []
    for _ in range(n):
        img, lab = synth.draw_7seg(rng, synth.random_label(rng, rng.choice(["weight", "purity"])), rng.choice(["lcd", "led"]))
        img = synth.in_device(rng, img)
        if rng.random() < 0.5:
            img = synth.moire(rng, img)
        xs.append(synth.preprocess(synth.degrade(rng, img)))
        labs.append(lab)
    return {"screen_photo": (torch.from_numpy(np.stack(xs)), labs)}


@torch.no_grad()
def evaluate(model, sets, device):
    model.eval()
    res = {}
    for name, (x, labs) in sets.items():
        preds = []
        for i in range(0, len(x), 256):
            preds += decode(model(x[i:i + 256].to(device)))
        exact = sum(p == t for p, t in zip(preds, labs)) / len(labs)
        chars = sum(sum(a == b for a, b in zip(p, t)) for p, t in zip(preds, labs)) / max(1, sum(len(t) for t in labs))
        res[name] = {"n": len(labs), "exact": round(exact, 4), "char_acc": round(chars, 4)}
    model.train()
    allx = sum(v["exact"] * v["n"] for v in res.values()) / sum(v["n"] for v in res.values())
    return res, allx


def export_onnx(model, path: Path):
    model = model.cpu().eval()
    path.parent.mkdir(parents=True, exist_ok=True)
    dummy = torch.zeros(1, 1, synth.H, synth.W)
    torch.onnx.export(model, dummy, str(path), input_names=["image"], output_names=["logits"],
                      dynamic_axes={"image": {0: "n"}, "logits": {0: "n"}}, opset_version=17, dynamo=False)
    return path.stat().st_size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=12000)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--init", help="start from these weights (fine-tuning) instead of from scratch")
    ap.add_argument("--max-lr", type=float, default=3e-3)
    ap.add_argument("--screens", type=float, default=0.0, help="share of displays framed in their instrument (synth.sample)")
    ap.add_argument("--candidate", action="store_true",
                    help="write to model/out/candidate/ and leave the shipped model and results/ alone")
    args = ap.parse_args()
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model = Reader().to(device)
    if args.init:
        model.load_state_dict(torch.load(args.init, map_location=device))
    params = sum(p.numel() for p in model.parameters())
    print(f"params {params:,} on {device}" + (f", from {args.init}" if args.init else ""), flush=True)
    opt = torch.optim.AdamW(model.parameters(), lr=args.max_lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=args.max_lr, total_steps=args.steps, pct_start=0.1)
    ctc = nn.CTCLoss(blank=0, zero_infinity=True)
    loader = DataLoader(Synthetic(1, args.screens), batch_size=args.batch, num_workers=args.workers, collate_fn=collate,
                        persistent_workers=True, prefetch_factor=4)
    print("building validation sets...", flush=True)
    sets, screen_set = val_sets(), screen_val_set()
    out_dir = ROOT / "model" / "out" / ("candidate" if args.candidate else "")
    out_dir.mkdir(parents=True, exist_ok=True)
    best, t0, step = -1.0, time.time(), 0
    for x, targets, lengths, _ in loader:
        x = x.to(device)
        logits = model(x)                                         # B,T,C
        logp = logits.log_softmax(-1).permute(1, 0, 2)            # T,B,C
        in_len = torch.full((x.size(0),), logp.size(0), dtype=torch.long)
        loss = ctc(logp.cpu(), targets, in_len, lengths)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 5.0)
        opt.step()
        sched.step()
        step += 1
        if step % 200 == 0:
            print(f"step {step} loss {loss.item():.4f} lr {sched.get_last_lr()[0]:.5f} {time.time() - t0:.0f}s", flush=True)
        if step % 1000 == 0 or step == args.steps:
            res, allx = evaluate(model, sets, device)
            scr, _ = evaluate(model, screen_set, device)
            score = allx + (scr["screen_photo"]["exact"] if args.screens else 0)   # both held out, equal weight
            print(f"  val exact {allx:.4f} screen_photo {scr['screen_photo']['exact']:.4f} " +
                  " ".join(f"{k}={v['exact']:.3f}" for k, v in res.items()), flush=True)
            if score > best:
                best = score
                torch.save(model.state_dict(), out_dir / "reader.pt")
        if step >= args.steps:
            break
    model.load_state_dict(torch.load(out_dir / "reader.pt", map_location=device))
    res, allx = evaluate(model, sets, device)
    scr, _ = evaluate(model, screen_set, device)
    onnx_path = out_dir / "reader.onnx" if args.candidate else ROOT / "raseed" / "ui" / "app" / "model" / "reader.onnx"
    size = export_onnx(model, onnx_path)
    metrics = {
        "model": "convolutional CTC reader, 1x32x160 input, 40 steps, charset '0123456789.'",
        "params": params, "onnx_bytes": size, "train_steps": args.steps, "batch": args.batch,
        "train_minutes": round((time.time() - t0) / 60, 1),
        "synthetic_validation": res, "synthetic_validation_overall_exact": round(allx, 4),
        "screen_photo_validation": scr["screen_photo"],
        "note": "Measured on synthetic display images, made with fixed seeds, that training never saw. No photos of real shop instruments have been tested yet.",
    }
    if args.init:
        metrics["fine_tuned_from"] = {"weights": Path(args.init).name, "steps": args.steps, "max_lr": args.max_lr,
                                      "screens": args.screens}
    metrics_path = out_dir / "model_metrics.json" if args.candidate else ROOT / "results" / "model_metrics.json"
    metrics_path.parent.mkdir(exist_ok=True)
    metrics_path.write_text(json.dumps(metrics, indent=2))
    print(json.dumps(metrics, indent=2), flush=True)


if __name__ == "__main__":
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    main()
