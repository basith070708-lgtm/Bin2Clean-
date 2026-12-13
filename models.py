from datetime import datetime, timezone
from flask_login import UserMixin
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

db = SQLAlchemy()


class User(UserMixin, db.Model):
    __tablename__ = "Users"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="citizen")  # citizen | admin | authority
    avatar_url = db.Column(db.String(255), default="")
    neighborhood = db.Column(db.String(120), default="Central Eco District")
    total_xp = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)


class WasteCategory(db.Model):
    __tablename__ = "WasteCategories"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(60), unique=True, nullable=False)
    base_xp = db.Column(db.Integer, nullable=False, default=25)
    estimated_co2_kg_per_report = db.Column(db.Float, nullable=False, default=1.8)
    estimated_kg_diverted = db.Column(db.Float, nullable=False, default=2.5)
    color_hex = db.Column(db.String(16), nullable=False, default="#16A34A")
    description = db.Column(db.String(255), default="")


class GarbageReport(db.Model):
    __tablename__ = "GarbageReports"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=False)
    category_id = db.Column(db.Integer, db.ForeignKey("WasteCategories.id"), nullable=False)
    ai_predicted_category = db.Column(db.String(60), nullable=True)
    ai_confidence = db.Column(db.Float, nullable=True)
    ai_classifier_mode = db.Column(db.String(40), default="manual")
    ai_reasoning = db.Column(db.Text, default="")
    image_url = db.Column(db.String(255), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    location_description = db.Column(db.String(240), nullable=False)
    notes = db.Column(db.Text, default="")
    status = db.Column(db.String(20), nullable=False, default="Pending")
    reviewed_by = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=True)
    review_notes = db.Column(db.Text, default="")
    xp_awarded = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class Dustbin(db.Model):
    __tablename__ = "Dustbins"
    id = db.Column(db.Integer, primary_key=True)
    bin_code = db.Column(db.String(32), unique=True, nullable=False)
    name = db.Column(db.String(120), nullable=False)
    zone = db.Column(db.String(120), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    fill_level = db.Column(db.Integer, nullable=False, default=0)
    status = db.Column(db.String(20), nullable=False, default="Empty")
    sensor_mode = db.Column(db.String(20), nullable=False, default="simulated")
    battery_pct = db.Column(db.Integer, nullable=False, default=95)
    last_updated = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class IoTSensorReading(db.Model):
    __tablename__ = "IoTSensorReadings"
    id = db.Column(db.Integer, primary_key=True)
    dustbin_id = db.Column(db.Integer, db.ForeignKey("Dustbins.id"), nullable=False)
    fill_level = db.Column(db.Integer, nullable=False)
    temperature_c = db.Column(db.Float, nullable=False, default=22.0)
    battery_pct = db.Column(db.Integer, nullable=False, default=95)
    source_mode = db.Column(db.String(20), nullable=False, default="simulated")
    recorded_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class Badge(db.Model):
    __tablename__ = "Badges"
    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(64), unique=True, nullable=False)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(255), nullable=False)
    required_approved_reports = db.Column(db.Integer, nullable=False)
    icon_key = db.Column(db.String(40), nullable=False)
    tier = db.Column(db.String(30), nullable=False, default="Standard")


class UserBadge(db.Model):
    __tablename__ = "UserBadges"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=False)
    badge_id = db.Column(db.Integer, db.ForeignKey("Badges.id"), nullable=False)
    unlocked_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    __table_args__ = (db.UniqueConstraint("user_id", "badge_id", name="uq_user_badge"),)


class Reward(db.Model):
    __tablename__ = "Rewards"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=False)
    report_id = db.Column(db.Integer, db.ForeignKey("GarbageReports.id"), unique=True, nullable=True)
    points = db.Column(db.Integer, nullable=False)
    reason = db.Column(db.String(255), nullable=False)
    awarded_by = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class LeaderboardEntry(db.Model):
    __tablename__ = "Leaderboard"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("Users.id"), unique=True, nullable=False)
    weekly_xp = db.Column(db.Integer, nullable=False, default=0)
    monthly_xp = db.Column(db.Integer, nullable=False, default=0)
    all_time_xp = db.Column(db.Integer, nullable=False, default=0)
    approved_count = db.Column(db.Integer, nullable=False, default=0)
    badge_count = db.Column(db.Integer, nullable=False, default=0)
    rank_position = db.Column(db.Integer, nullable=False, default=0)
    updated_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class Notification(db.Model):
    __tablename__ = "Notifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=False)
    type = db.Column(db.String(40), nullable=False)
    title = db.Column(db.String(140), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    related_entity_id = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class CollectionTask(db.Model):
    __tablename__ = "CollectionTasks"
    id = db.Column(db.Integer, primary_key=True)
    report_id = db.Column(db.Integer, db.ForeignKey("GarbageReports.id"), nullable=True)
    dustbin_id = db.Column(db.Integer, db.ForeignKey("Dustbins.id"), nullable=True)
    assigned_to = db.Column(db.Integer, db.ForeignKey("Users.id"), nullable=True)
    priority = db.Column(db.String(20), nullable=False, default="Normal")
    task_status = db.Column(db.String(20), nullable=False, default="Assigned")
    resolution_notes = db.Column(db.Text, default="")
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    completed_at = db.Column(db.DateTime, nullable=True)
