FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
	PIP_NO_CACHE_DIR=1 \
	POETRY_VIRTUALENVS_CREATE=false \
	PYTHONPATH=/app

WORKDIR /app

# system deps for opencv + tesseract
RUN apt-get update && \
	apt-get install -y --no-install-recommends \
		build-essential \
		tesseract-ocr \
		ghostscript \
	&& rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . /app

EXPOSE 8000

# Use uvicorn to serve the FastAPI wrapper
CMD ["uvicorn", "api_server:app", "--host", "0.0.0.0", "--port", "8000"]
