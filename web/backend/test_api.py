from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_read_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Welcome to AI Recruitment Platform API"}

def test_get_jobs():
    response = client.get("/api/jobs/")
    assert response.status_code == 200
    assert len(response.json()) >= 2
    assert response.json()[0]["title"] == "Senior Backend Engineer"
