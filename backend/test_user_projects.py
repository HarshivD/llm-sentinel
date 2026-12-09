from app.core.database import SessionLocal
from app.models import User, Project

db = SessionLocal()

try:
    user = User(
        name="Test User",
        email="testuser@example.com",
        password_hash="dummy_hash_for_testing",
    )

    user.projects = [
        Project(
            name="LLM Evaluation Dashboard",
            description="Testing project one",
        ),
        Project(
            name="Model Benchmarking",
            description="Testing project two",
        ),
    ]

    db.add(user)
    db.commit()

    print("User and projects created successfully!")

    print(f"\nUser: {user.name}")

    for project in user.projects:
        print(f"Project: {project.name}")

except Exception as error:
    db.rollback()
    print("Error:", error)

finally:
    db.close()
