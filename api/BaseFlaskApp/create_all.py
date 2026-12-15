import os

from flask import Flask
from db_config.config import db  # импортируем db из твоего файла со схемами

def create_app():
    app = Flask(__name__)
    # URL к Postgres берётся из окружения (те же env-переменные, что у BaseFlaskApp)
    app.config['SQLALCHEMY_DATABASE_URI'] = os.environ["SQLALCHEMY_DATABASE_URI"]
    app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
    
    db.init_app(app)
    return app

if __name__ == "__main__":
    app = create_app()

    with app.app_context():
        print("Creating database tables…")
        db.create_all()
        print("Done! 🎉")
