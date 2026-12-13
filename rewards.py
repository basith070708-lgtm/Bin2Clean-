from flask import Blueprint, jsonify
from flask_login import current_user, login_required
from models import Reward

rewards_bp = Blueprint("rewards", __name__)


@rewards_bp.route("/rewards")
@login_required
def reward_history():
    items = Reward.query.filter_by(user_id=current_user.id).order_by(Reward.created_at.desc()).all()
    return jsonify([{"id": r.id, "points": r.points, "reason": r.reason, "created_at": r.created_at.isoformat()} for r in items])
