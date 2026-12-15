import requests
from oauthlib.oauth2 import WebApplicationClient
from flask import request, json

class Auth: 
	username = 'dev'
	name = 'Local developer'
	email = 'dev@example.com'

	def login(self):
		uri = request.base_url + "/callback"
		
		return uri

	def callback(self):
		userinfo_response = {
			'username': self.username,
			'name': self.name, 
			'email': self.email
		}

		return userinfo_response