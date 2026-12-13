from flask import Flask
from flask_login import LoginManager
import os

from config import Config
from models import User, db
from routes.admin import admin_bp
from routes.auth import auth_bp
from routes.authority import authority_bp
from routes.citizen import citizen_bp
from routes.iot import iot_bp
from routes.leaderboard import leaderboard_bp
from routes.reports import reports_bp
from routes.rewards import rewards_bp


def create_app() -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    db.init_app(app)

    login_manager = LoginManager()
    login_manager.login_view = "auth.login"
    login_manager.init_app(app)

    @login_manager.user_loader
    def load_user(user_id: str):
        return db.session.get(User, int(user_id))

    app.register_blueprint(auth_bp)
    app.register_blueprint(citizen_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(authority_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(leaderboard_bp)
    app.register_blueprint(rewards_bp)
    app.register_blueprint(iot_bp)

    return app


app = create_app()

if __name__ == "__main__":
    with app.app_context():
        db.create_all()
    app.run(host="0.0.0.0", port=5000, debug=False)
