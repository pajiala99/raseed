FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY raseed ./raseed
COPY results ./results
ENV RASEED_DB=/tmp/raseed.db PORT=8780
EXPOSE 8780
CMD ["sh", "-c", "uvicorn raseed.server:app --host 0.0.0.0 --port ${PORT}"]
