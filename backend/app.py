import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
supabase: Client | None = (
    create_client(supabase_url, supabase_key)
    if supabase_url and supabase_key
    else None
)


@app.after_request
def add_cors_headers(response):
    # Public API: allow the Vercel production and preview sites (and local dev).
    # No cookies are used, so wildcard origin is compatible with these requests.
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Accept, Authorization"
    response.headers["Access-Control-Max-Age"] = "600"
    return response


def database():
    if supabase is None:
        return None, (jsonify(error="Supabase is not configured."), 500)
    return supabase, None


def database_error(error: APIError):
    return jsonify(error="Database request failed.", details=error.message), 500


def attach_registration_counts(events):
    for event in events:
        related_counts = event.pop("registrations", []) or []
        event["registered_count"] = sum(
            int(row.get("count", 0) or 0) for row in related_counts
        )
    return events


@app.route("/", methods=["GET"])
def index():
    return jsonify(message="Events API is running.")


@app.route("/api/events", methods=["GET", "OPTIONS"])
def list_events():
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure
    try:
        response = client.table("events").select("*, registrations(count)").execute()
        return jsonify(attach_registration_counts(response.data)), 200
    except APIError as error:
        return database_error(error)


@app.route("/api/users", methods=["GET", "OPTIONS"])
def list_users():
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure
    try:
        response = client.table("users").select("id, email, role").order("email").execute()
        return jsonify(response.data), 200
    except APIError as error:
        return database_error(error)


@app.route("/api/events/<event_id>", methods=["GET", "OPTIONS"])
def get_event(event_id):
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure
    try:
        response = (
            client.table("events")
            .select("*, registrations(count)")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        if response.data is None:
            return jsonify(error="Event not found."), 404
        return jsonify(attach_registration_counts([response.data])[0]), 200
    except APIError as error:
        return database_error(error)


@app.route("/api/registrations", methods=["POST", "DELETE", "OPTIONS"])
def create_registration():
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure

    body = request.get_json(silent=True) or {}
    user_id = body.get("user_id")
    event_id = body.get("event_id")
    if request.method == "DELETE":
        if not user_id or not event_id:
            return jsonify(error="Both user_id and event_id are required."), 400
        try:
            deleted = (
                client.table("registrations")
                .delete()
                .eq("user_id", user_id)
                .eq("event_id", event_id)
                .select("id")
                .execute()
            )
            if not deleted.data:
                return jsonify(error="Registration not found."), 404
            return jsonify(message="Registration removed."), 200
        except APIError as error:
            return database_error(error)
    if not user_id or not event_id:
        return jsonify(error="Both user_id and event_id are required."), 400

    try:
        event_result = (
            client.table("events")
            .select("id, capacity")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        if event_result.data is None:
            return jsonify(error="Event not found."), 404

        existing = (
            client.table("registrations")
            .select("id")
            .eq("user_id", user_id)
            .eq("event_id", event_id)
            .limit(1)
            .execute()
        )
        if existing.data:
            return jsonify(error="User is already registered for this event."), 409

        capacity = event_result.data.get("capacity")
        if capacity is not None:
            registrations = (
                client.table("registrations")
                .select("id", count="exact", head=True)
                .eq("event_id", event_id)
                .execute()
            )
            if registrations.count is not None and registrations.count >= capacity:
                return jsonify(error="Event is at capacity."), 409

        created = (
            client.table("registrations")
            .insert({"user_id": user_id, "event_id": event_id})
            .execute()
        )
        return jsonify(created.data[0] if created.data else {}), 201
    except APIError as error:
        return database_error(error)


@app.route("/api/me/registrations", methods=["GET", "OPTIONS"])
def list_user_registrations():
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure
    user_id = request.args.get("user_id")
    if not user_id:
        return jsonify(error="user_id query parameter is required."), 400
    try:
        response = (
            client.table("registrations")
            .select("*, events(*)")
            .eq("user_id", user_id)
            .execute()
        )
        return jsonify(response.data), 200
    except APIError as error:
        return database_error(error)


@app.route("/api/events/<event_id>/registrations", methods=["GET", "OPTIONS"])
def list_event_registrations(event_id):
    if request.method == "OPTIONS":
        return "", 204
    client, failure = database()
    if failure:
        return failure
    try:
        event_result = (
            client.table("events")
            .select("id")
            .eq("id", event_id)
            .maybe_single()
            .execute()
        )
        if event_result.data is None:
            return jsonify(error="Event not found."), 404

        registrations = (
            client.table("registrations")
            .select("*, users(id, email, role)")
            .eq("event_id", event_id)
            .execute()
        )
        return jsonify(registrations.data), 200
    except APIError as error:
        return database_error(error)


if __name__ == "__main__":
    app.run(debug=True)
