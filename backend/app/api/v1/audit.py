from typing import List

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user, get_project_or_404
from app.core.db import get_db
from app.models.models import AuditLog, User
from app.schemas.schemas import AuditLogResponse


router = APIRouter(prefix="/audit", tags=["Audit Log"])


@router.get("", response_model=List[AuditLogResponse])
async def list_audit_logs(
    project_id: str = Query(..., description="ID of the project that scopes this request"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    flag_only: bool = False,
    env: str | None = None,
    flag_id: str | None = None,
    action: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = await get_project_or_404(db, project_id, current_user.id)
    query = select(AuditLog).where(AuditLog.project_id == project.id)
    if flag_only:
        query = query.where(AuditLog.flag_id.is_not(None))
    if env is not None:
        query = query.where(AuditLog.env == env)
    if flag_id is not None:
        query = query.where(AuditLog.flag_id == flag_id)
    if action is not None:
        query = query.where(AuditLog.action == action)
    result = await db.execute(
        query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).offset(offset).limit(limit)
    )
    return result.scalars().all()
