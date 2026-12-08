from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.dashboard import resumen_dashboard
from app.database import get_connection
from app.schemas import DashboardResumenOut

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/resumen", response_model=DashboardResumenOut)
def obtener_resumen(_usuario: dict = Depends(get_current_user)):
    conn = get_connection()
    cursor = None
    try:
        cursor = conn.cursor()
        return resumen_dashboard(cursor)
    finally:
        if cursor is not None:
            cursor.close()
        conn.close()
