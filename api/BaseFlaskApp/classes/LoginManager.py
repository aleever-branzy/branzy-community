from flask import request
from flask_login import LoginManager
from db_config.config import UserDbTable
import jwt

##################### LOGIN #####################
login_manager = LoginManager()
login_manager.login_view = 'administrator.login'


@login_manager.user_loader
def load_user(user_id):
    return UserDbTable.query.filter_by(id=int(user_id), is_active=True).first()
