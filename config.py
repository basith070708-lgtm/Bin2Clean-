import os


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or os.urandom(32)
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL") or "sqlite:///bin2clean.db"
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "images", "uploads")
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB upload cap
    ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
    ADMIN_PASSCODE = os.environ.get("ADMIN_PASSCODE", "")
    IOT_INGEST_KEY = os.environ.get("IOT_INGEST_KEY", "")
