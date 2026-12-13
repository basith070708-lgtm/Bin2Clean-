import os
from functools import wraps
from flask import Blueprint, abort, jsonify, render_template, request, redirect, url_for
from flask_login import current_user, login_required, login_user, logout_user
from models import User, db

auth_bp = Blueprint("auth", __name__)


def role_required(*roles):
    def decorator(fn):
        @wraps(fn)
        @login_required
        def wrapper(*args, **kwargs):
            if current_user.role not in roles:
                abort(403)
            return fn(*args, **kwargs)

        return wrapper

    return decorator


@auth_bp.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        data = request.get_json(silent=True) or request.form
        name = str(data.get("name", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        role = data.get("role", "citizen")
        if role not in ("citizen", "authority"):
            role = "citizen"

        if len(name) < 2 or not email or len(password) < 6:
            return jsonify({"error": "Valid name, email, and password (min 6 chars) required."}), 400
        if User.query.filter_by(email=email).first():
            return jsonify({"error": "Email already registered."}), 409

        user = User(name=name, email=email, role=role, neighborhood=str(data.get("neighborhood", "Civic Plaza")))
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        login_user(user)
        return jsonify({"message": "Registered", "role": user.role}), 201

    return render_template("register.html")


@auth_bp.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        data = request.get_json(silent=True) or request.form
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))
        user = User.query.filter_by(email=email).first()
        if not user or not user.check_password(password):
            return jsonify({"error": "Invalid credentials."}), 401
        login_user(user)
        return jsonify({"message": "Signed in", "role": user.role})

    return render_template("login.html")


@auth_bp.route("/logout")
@login_required
def logout():
    logout_user()
    return redirect(url_for("auth.login"))
