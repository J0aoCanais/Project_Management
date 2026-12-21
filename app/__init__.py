"""Application for Imoventures CRM.
 
Run locally:    flask run
Migrations:     RUN_MIGRATIONS=1 flask db upgrade
"""

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix


from .config import Config
from .extensions import csrf, db, limiter, login_manager, migrate
from .security import register_security_hooks


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)
 
    # Behind a reverse proxy (Render, Nginx, ...) so Flask sees the real scheme/IP.
    if app.config["IS_PROD"]:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
 
    # Attach the shared extensions to this app
    db.init_app(app)
    migrate.init_app(app, db)
    csrf.init_app(app)
    login_manager.init_app(app)
    limiter.init_app(app)
 
    # Blueprints (imported here, after the extensions exist)
    from .auth.routes import auth_bp
    from .demos import demos_bp
    from .contacts.routes import contacts_bp
    from .leads.leads_routes import leads_bp
    from .properties.routes import properties_bp
    from .opportunities.routes import opportunities_bp
    from .zones.routes import zones_bp
    from .configs.routes import configs_bp
    from .investors.routes import investors_bp
    from .works.routes import works_bp
    from .operations.routes import operations_bp
 
    app.register_blueprint(demos_bp, url_prefix="/api/demos")           # /, /health, /account
    app.register_blueprint(auth_bp)                                     # /login, /logout
    app.register_blueprint(configs_bp, url_prefix="/api/configs")
    app.register_blueprint(contacts_bp, url_prefix="/api/contacts")     # /contacts
    app.register_blueprint(leads_bp, url_prefix="/api/leads")        # /leads
    app.register_blueprint(properties_bp, url_prefix="/api/properties")
    app.register_blueprint(opportunities_bp, url_prefix="/api/opportunities")
    app.register_blueprint(zones_bp, url_prefix="/api/zones")
    app.register_blueprint(investors_bp, url_prefix="/api/investors")
    app.register_blueprint(works_bp, url_prefix="/api/works")
    app.register_blueprint(operations_bp, url_prefix="/api/operations")

    # Last: the React app answers every other path (only when the bundle is built).
    from .spa import spa_bp

    app.register_blueprint(spa_bp)

    register_security_hooks(app)
 
    from .cli import register_cli
 
    register_cli(app)
 
    return app
