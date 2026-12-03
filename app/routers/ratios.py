"""POST /ratio: pure calculation, no model call."""
from fastapi import APIRouter

from app.schemas import RatioRequest, RatioResponse
from app.services.ratios import calculate

router = APIRouter(prefix="/ratio", tags=["ratios"])


@router.post("", response_model=RatioResponse)
def post_ratio(payload: RatioRequest) -> RatioResponse:
    return calculate(payload)
