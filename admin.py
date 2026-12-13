from datetime import datetime, timezone
from flask import Blueprint, jsonify, render_template, request
from flask_login import current_user
from models import Badge, CollectionTask, Dustbin, GarbageReport, Notification, Reward, User, UserBadge, WasteCategory, db
from routes.auth import role_required

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")


@admin_bp.route("/dashboard")
@role_required("admin")
def dashboard():
    reports = GarbageReport.query.order_by(GarbageReport.created_at.desc()).all()
    citizens = User.query.filter_by(role="citizen").all()
    dustbins = Dustbin.query.all()
    return render_template("admin_dashboard.html", reports=reports, citizens=citizens, dustbins=dustbins)


@admin_bp.route("/reports/<int:report_id>/review", methods=["POST"])
@role_required("admin")
def review_report(report_id: int):
    report = db.session.get(GarbageReport, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404

    data = request.get_json(silent=True) or request.form
    decision = data.get("decision")
    if decision not in ("Approved", "Rejected"):
        return jsonify({"error": "Invalid decision"}), 400

    report.status = decision
    report.reviewed_by = current_user.id
    report.review_notes = str(data.get("review_notes", ""))
    report.updated_at = datetime.now(timezone.utc)

    if decision == "Approved":
        existing_reward = Reward.query.filter_by(report_id=report.id).first()
        if not existing_reward:
            category = db.session.get(WasteCategory, report.category_id)
            pts = category.base_xp if category else 25
            report.xp_awarded = pts
            db.session.add(Reward(user_id=report.user_id, report_id=report.id, points=pts, reason=f"Approved report #{report.id}", awarded_by=current_user.id))
            reporter = db.session.get(User, report.user_id)
            if reporter:
                reporter.total_xp += pts
            db.session.add(Notification(user_id=report.user_id, type="xp_credited", title=f"+{pts} XP Credited", message=f"Report #{report.id} approved."))

        approved_count = GarbageReport.query.filter(
            GarbageReport.user_id == report.user_id,
            GarbageReport.status.in_(["Approved", "Resolved"]),
        ).count()
        for badge in Badge.query.filter(Badge.required_approved_reports <= approved_count).all():
            if not UserBadge.query.filter_by(user_id=report.user_id, badge_id=badge.id).first():
                db.session.add(UserBadge(user_id=report.user_id, badge_id=badge.id))
                db.session.add(Notification(user_id=report.user_id, type="badge_unlocked", title=f"Badge Unlocked: {badge.name}", message=badge.description))

        if not CollectionTask.query.filter_by(report_id=report.id).first():
            db.session.add(CollectionTask(report_id=report.id, priority="Normal", task_status="Assigned"))

    db.session.commit()
    return jsonify({"status": report.status, "xp_awarded": report.xp_awarded})
