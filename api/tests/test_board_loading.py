"""Verify board relationship loading stays bounded and preserves card data."""
import os
import sys
import unittest

from flask import Flask
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import event

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'BaseFlaskApp'))
from services.board_loading import load_board_tasks

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite://'
db = SQLAlchemy(app)

task_labels = db.Table('task_labels',
    db.Column('task_id', db.Integer, db.ForeignKey('task.id'), primary_key=True),
    db.Column('label_id', db.Integer, db.ForeignKey('label.id'), primary_key=True))

class Phase(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String)

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String)

class Label(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String)

class Task(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer)
    deleted = db.Column(db.Boolean, default=False)
    phase_id = db.Column(db.Integer, db.ForeignKey('phase.id'))
    phase = db.relationship(Phase)
    labels = db.relationship(Label, secondary=task_labels, order_by=Label.name)
    user_links = db.relationship('UserLink', back_populates='task')

class UserLink(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    task_id = db.Column(db.Integer, db.ForeignKey('task.id'))
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'))
    task = db.relationship(Task, back_populates='user_links')
    user_info = db.relationship(User)

class BoardLoadingTest(unittest.TestCase):
    def test_batched_relationships_and_project_filter(self):
        with app.app_context():
            db.create_all()
            user = User(name='A')
            label = Label(name='Label')
            phase = Phase(name='Phase')
            for n in range(30):
                t = Task(project_id=1, phase=phase, labels=[label])
                t.user_links.append(UserLink(user_info=user))
                db.session.add(t)
            db.session.add_all([Task(project_id=2), Task(project_id=1, deleted=True)])
            db.session.commit()
            ids = [row[0] for row in db.session.query(Task.id).all()]
            db.session.remove()
            statements = []
            def count_query(conn, cursor, statement, parameters, context, many):
                statements.append(statement)
            event.listen(db.engine, 'before_cursor_execute', count_query)
            try:
                cards = load_board_tasks(Task, UserLink, 1, ids)
                snapshot = [(t.id, t.phase.name, [l.name for l in t.labels],
                             [link.user_info.name for link in t.user_links]) for t in cards]
                self.assertEqual(len(snapshot), 30)
                self.assertTrue(all(row[1:] == ('Phase', ['Label'], ['A']) for row in snapshot))
                self.assertLessEqual(len(statements), 5)
            finally:
                event.remove(db.engine, 'before_cursor_execute', count_query)
                db.session.remove()
                db.drop_all()

if __name__ == '__main__':
    unittest.main()
