from flask import Blueprint, render_template, request
from flask_login import login_required
from models import User

leaderboard_bp = Blueprint("leaderboard", __name__)


@leaderboard_bp.route("/leaderboard")
@login_required
def view_leaderboard():
    period = request.args.get("period", "all")
    top10 = User.query.filter_by(role="citizen").order_by(User.total_xp.desc()).limit(10).all()
    return render_template("leaderboard.html", top10=top10, period=period)
