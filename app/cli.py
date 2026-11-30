"""CLI command allowing to create users for the application

Run locally:    flask create-user <username> <access-level>
With docker:    docker compose run --rm web flask create-user <username> <access-level>

"""

import click
from .security import hash_password
from .models import User
from .extensions import db

# ----------------------------------------------------------------------------
# CLI: there is no public signup, so accounts are created from the terminal
# ----------------------------------------------------------------------------
def register_cli(app):
    @app.cli.command("create-user")
    @click.argument("username")
    @click.argument("access_level", type=click.Choice(["owner", "investor"]))
    def create_user(username, access_level):
        """Create a user:  flask create-user alice owner"""
        if db.session.execute(
            db.select(User).filter_by(username=username)
        ).scalar_one_or_none():
            raise click.ClickException(f"User '{username}' already exists.")

        password = click.prompt("Password", hide_input=True, confirmation_prompt=True)
        if len(password) < 12:
            raise click.ClickException("Password must be at least 12 characters.")

        db.session.add(
            User(username=username, password_hash=hash_password(password), access_level=access_level, email=username)
        )
        db.session.commit()
        click.echo(f"Created {access_level} '{username}'.")

    register_demo_cli(app)

# ----------------------------------------------------------------------------
# CLI: demo data for a fresh database (e.g. the free Render deploy).
# Idempotent: running it again only adds what is missing.
# ----------------------------------------------------------------------------
DEMO_PHASES = [
    "novo", "contactado", "analise financeira", "informacao pendente", "due diligence", "negociacao", "cpcv", "aprovado",
    "em aquisicao", "adquirido", "em obra", "em preparacao para venda", "a venda", "vendido", "fechado",
]
DEMO_ZONES = ["Alta", "Baixa", "Celas", "Solum", "Santa Clara", "Olivais"]
DEMO_ROLES = ["Proprietário", "Comprador", "Consultor", "Empreiteiro", "Fornecedor", "Arquiteto"]
DEMO_SOURCES = ["Site", "Instagram", "Idealista", "Indicação"]
# (contact, phone, zone, property type, sale motive, typology, address, district, asking price, VVR)
DEMO_LEADS = [
    ("Marta Ribeiro", "912345678", "Baixa", "Apartamento", "Herança", "T2", "Rua da Sofia, 82, Coimbra", "Lisboa", 150000, 240000),
    ("João Noronha", "934102889", "Celas", "Moradia", "Emigração ou mudança", "T4", "Rua do Brasil, 120, Celas", "Outro", 275000, 380000),
    ("Carla Mendes", "966334120", "Solum", "Apartamento", "Dificuldades financeiras", "T3", None, "Setúbal", None, None),
    ("Rui Valente", "918422301", "Alta", "Prédio", "Obras necessárias", None, "Rua da Alta, 14, Coimbra", "Lisboa", 420000, 610000),
    ("Sofia Matos", "925781442", "Santa Clara", "Apartamento", "Divórcio ou separação", "T1", None, "Outro", None, None),
]


def register_demo_cli(app):
    @app.cli.command("seed-demo")
    @click.option("--admin-password", default="admin", show_default=True)
    def seed_demo(admin_password):
        """Lookup tables, five leads with a property, and the user 'admin'."""
        from datetime import datetime, timezone
        from decimal import Decimal

        from sqlalchemy import func, text

        from .models import Contact, Lead, LeadSource, Phase, Property, Role, Zone

        def missing(model, name):
            return db.session.execute(db.select(model).filter_by(name=name)).scalar_one_or_none() is None

        if db.session.scalar(db.select(func.count()).select_from(Phase)) == 0:
            for position, name in enumerate(DEMO_PHASES, start=1):
                db.session.add(Phase(id=position, name=name, position=position))
            db.session.flush()
            db.session.execute(text("SELECT setval('phase_id_seq', (SELECT MAX(id) FROM phase))"))
        for name in DEMO_ZONES:
            if missing(Zone, name):
                db.session.add(Zone(name=name))
        for name in DEMO_ROLES:
            if missing(Role, name):
                db.session.add(Role(name=name))
        for name in DEMO_SOURCES:
            if missing(LeadSource, name):
                db.session.add(LeadSource(name=name, is_active=True))
        db.session.flush()

        zones = {zone.name: zone for zone in db.session.execute(db.select(Zone)).scalars()}
        owner = db.session.execute(db.select(Role).filter_by(name="Proprietário")).scalar_one()
        source = db.session.execute(db.select(LeadSource).filter_by(name="Site")).scalar_one()
        if db.session.scalar(db.select(func.count()).select_from(Lead)) == 0:
            for name, phone, zone, ptype, motive, typology, address, district, asking, vvr in DEMO_LEADS:
                contact = Contact(name=name, phone_number=phone, zone=zones[zone], roles=[owner])
                db.session.add(contact)
                db.session.flush()
                lead = Lead(
                    status="Nova",
                    message=f"Quer vender: {ptype.lower()} ({motive.lower()}).",
                    created_at=datetime.now(timezone.utc),
                    lead_source_id=source.id,
                    contact_id=contact.id,
                )
                db.session.add(lead)
                db.session.flush()
                db.session.add(Property(
                    lead_id=lead.id, zone_id=zones[zone].id, property_type=ptype, sale_motive=motive, contact_owns=True,
                    typology=typology, address=address, district=district,
                    asking_price=Decimal(asking) if asking else None, vvr=Decimal(vvr) if vvr else None,
                ))

        admin = db.session.execute(db.select(User).filter_by(username="admin")).scalar_one_or_none()
        if admin is None:
            db.session.add(User(username="admin", email="admin", password_hash=hash_password(admin_password), access_level="owner"))
        db.session.commit()
        click.echo("Demo data ready (login: admin).")
