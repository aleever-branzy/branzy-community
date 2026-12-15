import os

import requests
from oauthlib.oauth2 import WebApplicationClient
from flask import request, json

class Auth: 
	# Устаревший веб-коннектор (в приложении не используется). Значения только из окружения.
	CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
	CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "")
	DISCOVERY_URL = ("https://accounts.google.com/.well-known/openid-configuration")

	def __init__(self):
		self.client = WebApplicationClient(self.CLIENT_ID)


	def get_login_cfg(self):
		return requests.get(self.DISCOVERY_URL).json()

	def login(self, scope=["openid", "email", "profile"]):
		provider_cfg = self.get_login_cfg()
		auth_endpoint = provider_cfg["authorization_endpoint"]
		
		request_uri = self.client.prepare_request_uri(
			auth_endpoint,
			redirect_uri=request.base_url + "/callback",
			scope=scope)

		return request_uri

	def callback(self):
		code  = request.args.get('code')
		provider_cfg = self.get_login_cfg()
		token_endpoint = provider_cfg["token_endpoint"]
		
		# Prepare and send a request to get tokens!
		token_url, headers, body = self.client.prepare_token_request(
			token_endpoint,
			authorization_response=request.url,
			redirect_url=request.base_url,
			code=code
		)
		token_response = requests.post(
			token_url,
			headers=headers,
			data=body,
			auth=(self.CLIENT_ID, self.CLIENT_SECRET),
		)

		# Parse the tokens!
		self.client.parse_request_body_response(json.dumps(token_response.json()))
		
		userinfo_endpoint = provider_cfg["userinfo_endpoint"]
		uri, headers, body = self.client.add_token(userinfo_endpoint)
		userinfo_response = requests.get(uri, headers=headers, data=body).json()

		return userinfo_response