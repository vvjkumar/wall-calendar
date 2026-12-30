FROM python:3.13-slim
WORKDIR /app
RUN pip install --no-cache-dir pypowerwall==0.28.5 && useradd --create-home app && mkdir /auth && chown app /auth
COPY main.py reading.py ./
USER app
ENV PW_AUTH_PATH=/auth
CMD ["python", "-u", "main.py"]
