from flask import Flask, make_response, jsonify, request
from sentence_transformers import SentenceTransformer
import os

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("FLASK_APP_SECRET", "")

model = SentenceTransformer('intfloat/multilingual-e5-large')


def _encode(text: str, mode: str):
    prefix = "query: " if mode == "query" else "passage: "
    return model.encode(prefix + str(text or "").strip()).tolist()


@app.route("/embeddings", methods=["POST"])
def embeddings():
    payload = request.get_json(silent=True) or {}
    mode = "query" if payload.get("mode") == "query" else "passage"
    texts = payload.get("texts")
    if texts is None:
        texts = [payload.get("text", "")]
    if not isinstance(texts, list):
        return jsonify({"error": "texts must be an array"}), 400
    vectors = [_encode(text, mode) for text in texts]
    return jsonify({"vectors": vectors, "query_vector": vectors[0] if vectors else None})


@app.route("/sentance_transformer/<string:question>", methods=["GET", "POST"])
def sentance_transformer(question):
    return make_response(jsonify({"query_vector": _encode(question, "query")}), 200)


@app.route("/sentance_transformer_passage/<string:text>", methods=["GET", "POST"])
def sentance_transformer_passage(text):
    return make_response(jsonify({"query_vector": _encode(text, "passage")}), 200)


if __name__ == "__main__":
    app.run(debug=False, port=5021)
