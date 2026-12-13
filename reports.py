import os
import uuid
from flask import Blueprint, current_app, jsonify, render_template, request
from flask_login import current_user, login_required
from werkzeug.utils import secure_filename
from ai.waste_classifier import classify_waste_image
from models import GarbageReport, Notification, WasteCategory, db

reports_bp = Blueprint("reports", __name__, url_prefix="/reports")


@reports_bp.route("/new", methods=["GET", "POST"])
@login_required
def submit_report():
    if request.method == "POST":
        image = request.files.get("image")
        if not image or not image.filename:
            return jsonify({"error": "Image upload is required."}), 400
        ext = secure_filename(image.filename).rsplit(".", 1)[-1].lower()
        if ext not in current_app.config["ALLOWED_EXTENSIONS"]:
            return jsonify({"error": "Unsupported image extension."}), 400

        raw_bytes = image.read()
        ai_result = classify_waste_image(image.filename, raw_bytes)

        filename = f"{uuid.uuid4().hex}.{ext}"
        save_path = os.path.join(current_app.config["UPLOAD_FOLDER"], filename)
        with open(save_path, "wb") as fp:
            fp.write(raw_bytes)

        category_id = int(request.form.get("category_id", 1))
        report = GarbageReport(
            user_id=current_user.id,
            category_id=category_id,
            ai_predicted_category=ai_result["category"],
            ai_confidence=ai_result["confidence"],
            ai_classifier_mode=ai_result["mode"],
            ai_reasoning=ai_result["reasoning"],
            image_url=f"/static/images/uploads/{filename}",
            latitude=float(request.form.get("latitude", 0.0)),
            longitude=float(request.form.get("longitude", 0.0)),
            location_description=str(request.form.get("location_description", "")).strip(),
            notes=str(request.form.get("notes", "")).strip(),
        )
        db.session.add(report)
        db.session.flush()
        db.session.add(Notification(user_id=current_user.id, type="report_submitted", title="Report Submitted", message=f"Report #{report.id} is pending review."))
        db.session.commit()
        return jsonify({"id": report.id, "ai": ai_result}), 201

    categories = WasteCategory.query.all()
    return render_template("report_garbage.html", categories=categories)
