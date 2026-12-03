"""Structured JSON logging, opt-in via LOG_FORMAT=json.

Local development reads plain-text logs more naturally, so JSON is
reserved for production where a log platform is parsing. Request-scoped
fields (request_id, path, method, latency) are stitched on by the
middleware.
"""
from __future__ import annotations

import json
import logging
import os
import sys
from datetime import datetime


class JsonFormatter(logging.Formatter):
    _reserved = {
        "name", "msg", "args", "levelname", "levelno", "pathname", "filename",
        "module", "exc_info", "exc_text", "stack_info", "lineno", "funcName",
        "created", "msecs", "relativeCreated", "thread", "threadName",
        "processName", "process", "message", "asctime",
    }

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.utcfromtimestamp(record.created).isoformat() + "Z",
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            if key not in self._reserved and not key.startswith("_"):
                payload[key] = value
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure() -> None:
    log_format = os.environ.get("LOG_FORMAT", "text").lower()
    level = os.environ.get("LOG_LEVEL", "INFO").upper()

    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)

    handler = logging.StreamHandler(sys.stdout)
    if log_format == "json":
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(logging.Formatter(
            "%(asctime)s %(name)s %(levelname)s %(message)s"
        ))
    root.setLevel(level)
    root.addHandler(handler)

    # Trim noisy upstream loggers to warnings so the service's own logs read clean.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("google_genai.models").setLevel(logging.WARNING)
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
