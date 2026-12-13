from app import app
from models import Badge, Dustbin, WasteCategory, db


def init_db() -> None:
    with app.app_context():
        db.create_all()
        if WasteCategory.query.count() == 0:
            categories = [
                WasteCategory(name="Plastic", base_xp=35, estimated_co2_kg_per_report=2.4, estimated_kg_diverted=3.2, color_hex="#16A34A"),
                WasteCategory(name="Paper", base_xp=25, estimated_co2_kg_per_report=1.6, estimated_kg_diverted=2.8, color_hex="#0D9488"),
                WasteCategory(name="Metal", base_xp=45, estimated_co2_kg_per_report=4.1, estimated_kg_diverted=2.1, color_hex="#2563EB"),
                WasteCategory(name="Glass", base_xp=40, estimated_co2_kg_per_report=1.9, estimated_kg_diverted=3.6, color_hex="#7C3AED"),
                WasteCategory(name="Organic Waste", base_xp=30, estimated_co2_kg_per_report=1.3, estimated_kg_diverted=4.5, color_hex="#65A30D"),
                WasteCategory(name="General Waste", base_xp=20, estimated_co2_kg_per_report=0.8, estimated_kg_diverted=2.0, color_hex="#64748B"),
            ]
            db.session.add_all(categories)

        if Badge.query.count() == 0:
            badges = [
                Badge(slug="first-report", name="First Report", description="First approved garbage report.", required_approved_reports=1, icon_key="sprout", tier="Bronze"),
                Badge(slug="eco-starter", name="Eco Starter", description="5 approved garbage reports.", required_approved_reports=5, icon_key="leaf", tier="Bronze"),
                Badge(slug="eco-warrior", name="Eco Warrior", description="10 approved garbage reports.", required_approved_reports=10, icon_key="shield", tier="Silver"),
                Badge(slug="green-hero", name="Green Hero", description="25 approved garbage reports.", required_approved_reports=25, icon_key="award", tier="Gold"),
                Badge(slug="recycling-master", name="Recycling Master", description="50 approved garbage reports.", required_approved_reports=50, icon_key="recycle", tier="Platinum"),
                Badge(slug="clean-city-champion", name="Clean City Champion", description="100 approved garbage reports.", required_approved_reports=100, icon_key="crown", tier="Emerald"),
            ]
            db.session.add_all(badges)

        if Dustbin.query.count() == 0:
            bins = [
                Dustbin(bin_code="BIN-101", name="Civic Plaza Solar Compactor", zone="Civic Plaza", latitude=37.7792, longitude=-122.4191, fill_level=88, status="Full"),
                Dustbin(bin_code="BIN-102", name="Market Transit Hub Bin A", zone="Midtown Park", latitude=37.7768, longitude=-122.4148, fill_level=56, status="Half Full"),
                Dustbin(bin_code="BIN-103", name="Greenbelt Trailhead Station", zone="Greenbelt North", latitude=37.7824, longitude=-122.4235, fill_level=19, status="Empty"),
            ]
            db.session.add_all(bins)

        db.session.commit()
        print("Bin2Clean SQLite database initialized successfully.")


if __name__ == "__main__":
    init_db()
