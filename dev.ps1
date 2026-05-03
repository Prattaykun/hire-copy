# Start Backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "& .\.venv\Scripts\Activate.ps1; cd web/backend; python -m uvicorn main:app --reload"

# Start Frontend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd web/frontend; npm run dev"
