import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

db_url = os.environ.get("SQLALCHEMY_DATABASE_URI", "")

engine = create_engine(
    db_url,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)
Session = sessionmaker(bind=engine)
