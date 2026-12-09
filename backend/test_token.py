import uuid
import jwt

from app.services.token_service import (
    create_access_token,
    decode_access_token,
)

# Generate a sample user ID
user_id = uuid.uuid4()

# Generate JWT
token = create_access_token(user_id)

print("JWT generated successfully!")

# Decode JWT
payload = decode_access_token(token)

print("Token verified successfully!")
print("User ID:", payload["sub"])
print("Expiration:", payload["exp"])

# Test invalid token
try:
    decode_access_token("invalid.token.value")
except jwt.InvalidTokenError:
    print("Invalid token correctly rejected!")
