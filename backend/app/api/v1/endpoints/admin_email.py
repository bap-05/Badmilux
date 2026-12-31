from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response

from app.api.v1.endpoints.auth import require
from app.services.mailtrap_inbox import MailtrapInboxError, MailtrapInboxSettings, list_messages, message_body

router = APIRouter(dependencies=[Depends(require("ADMIN", "ADMIN_TAM_THOI"))])


def inbox_settings():
    return MailtrapInboxSettings()


@router.get("")
def inbox(settings: Annotated[MailtrapInboxSettings, Depends(inbox_settings)]):
    try:
        return list_messages(settings)
    except MailtrapInboxError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get("/{message_id}")
def detail(message_id: int, response: Response, settings: Annotated[MailtrapInboxSettings, Depends(inbox_settings)]):
    if message_id <= 0:
        raise HTTPException(404, "Không tìm thấy email.")
    response.headers["Cache-Control"] = "no-store"
    try:
        return {"body": message_body(settings, message_id)}
    except MailtrapInboxError as exc:
        raise HTTPException(503, str(exc)) from exc
