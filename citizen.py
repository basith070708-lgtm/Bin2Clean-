from flask import Blueprint, jsonify, render_template
from flask_login import current_user, login_required
from models import Badge, GarbageReport, Notification, UserBadge

citizen_bp = Blueprint("citizen", __name__)


@citizen_bp.route("/")
@citizen_bp.route("/citizen/dashboard")
@login_required
def dashboard():
    reports = GarbageReport.query.filter_by(user_id=current_user.id).order_by(GarbageReport.created_at.desc()).all()
    notifications = Notification.query.filter_by(user_id=current_user.id).order_by(Notification.created_at.desc()).limit(20).all()
    return render_template("citizen_dashboard.html", reports=reports, notifications=notifications)


@citizen_bp.route("/citizen/scorecard")
@login_required
def scorecard():
    total = GarbageReport.query.filter_by(user_id=current_user.id).count()
    approved = GarbageReport.query.filter(
        GarbageReport.user_id == current_user.id,
        GarbageReport.status.in_(["Approved", "Resolved"]),
    ).count()
    badges = UserBadge.query.filter_by(user_id=current_user.id).count()
    return render_template("scorecard.html", total=total, approved=approved, badges=badges)


@citizen_bp.route("/citizen/badges")
@login_required
def badges():
    all_badges = Badge.query.order_by(Badge.required_approved_reports.asc()).all()
    unlocked = {ub.badge_id: ub.unlocked_at for ub in UserBadge.query.filter_by(user_id=current_user.id).all()}
    return render_template("badges.html", badges=all_badges, unlocked=unlocked)
