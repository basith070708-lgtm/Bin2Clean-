from datetime import datetime, timezone
import random
from flask import Blueprint, jsonify, render_template, request
from flask_login import login_required
from models import Dustbin, IoTSensorReading, db
from routes.auth import role_required

iot_bp = Blueprint("iot", __name__)


def compute_status(fill_level: int) -> str:
    if fill_level <= 30:
        return "Empty"
    if fill_level <= 75:
        return "Half Full"
    return "Full"


@iot_bp.route("/dustbins")
@login_required
def dustbins_view():
    bins = Dustbin.query.order_by(Dustbin.fill_level.desc()).all()
    return render_template("dustbins.html", dustbins=bins)


@iot_bp.route("/api/iot/readings", methods=["POST"])
def ingest_reading():
    data = request.get_json(silent=True) or {}
    bin_code = str(data.get("bin_code", "")).strip().upper()
    fill_level = int(data.get("fill_level", -1))
    if not bin_code or fill_level < 0 or fill_level > 100:
        return jsonify({"error": "Valid bin_code and fill_level (0-100) required."}), 400

    dustbin = Dustbin.query.filter_by(bin_code=bin_code).first()
    if not dustbin:
        return jsonify({"error": "Dustbin not found"}), 404

    dustbin.fill_level = fill_level
    dustbin.status = compute_status(fill_level)
    dustbin.sensor_mode = "iot_webhook"
    dustbin.last_updated = datetime.now(timezone.utc)
    db.session.add(IoTSensorReading(dustbin_id=dustbin.id, fill_level=fill_level, source_mode="iot_webhook"))
    db.session.commit()
    return jsonify({"accepted": True, "bin_code": bin_code, "status": dustbin.status}), 201


@iot_bp.route("/api/iot/simulate", methods=["POST"])
@role_required("admin", "authority")
def simulate_cycle():
    bins = Dustbin.query.all()
    for b in bins:
        b.fill_level = max(5, min(100, b.fill_level + random.randint(-3, 15)))
        b.status = compute_status(b.fill_level)
        b.sensor_mode = "simulated"
        b.last_updated = datetime.now(timezone.utc)
        db.session.add(IoTSensorReading(dustbin_id=b.id, fill_level=b.fill_level, source_mode="simulated"))
    db.session.commit()
    return jsonify({"mode": "simulated", "updated": len(bins)})
