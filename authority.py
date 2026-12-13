from datetime import datetime, timezone
from flask import Blueprint, jsonify, render_template, request
from models import CollectionTask, Dustbin, GarbageReport, Notification, db
from routes.auth import role_required

authority_bp = Blueprint("authority", __name__, url_prefix="/authority")


@authority_bp.route("/dashboard")
@role_required("authority", "admin")
def dashboard():
    reports = GarbageReport.query.filter(GarbageReport.status.in_(["Approved", "Resolved"])).all()
    full_bins = Dustbin.query.filter(Dustbin.fill_level >= 76).all()
    tasks = CollectionTask.query.order_by(CollectionTask.created_at.desc()).all()
    return render_template("authority_dashboard.html", reports=reports, full_bins=full_bins, tasks=tasks)


@authority_bp.route("/reports/<int:report_id>/resolve", methods=["POST"])
@role_required("authority", "admin")
def resolve_report(report_id: int):
    report = db.session.get(GarbageReport, report_id)
    if not report or report.status not in ("Approved", "Resolved"):
        return jsonify({"error": "Approved report not found"}), 404
    report.status = "Resolved"
    report.updated_at = datetime.now(timezone.utc)
    db.session.add(Notification(user_id=report.user_id, type="report_resolved", title="Report Resolved", message=f"Report #{report.id} has been collected."))
    db.session.commit()
    return jsonify({"status": "Resolved"})
