from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import current, throttle
from app.dependencies.database import get_db
from app.schemas.advice import AdviceRequest, AdviceResponse, RacketProfile
from app.services import catalog, chat_intent, racket_advice

router = APIRouter()


@router.post("/rackets", response_model=AdviceResponse)
def advise_rackets(request: AdviceRequest, db: Session = Depends(get_db), user=Depends(current)):
    throttle(("racket-advice", user["id"]), 12)
    return build_advice(request, db)


@router.post("/rackets/find", response_model=AdviceResponse)
def find_rackets(profile: RacketProfile, db: Session = Depends(get_db)):
    return racket_advice.find_rackets(profile, catalog.list_products(db))


def build_advice(request: AdviceRequest, db: Session) -> AdviceResponse:
    direct = racket_advice.direct_reply(request.question)
    studio = direct and any(link.href == "/ca-nhan-hoa" for link in direct.links)
    if direct and not (studio and racket_advice.product_details_question(request.question)):
        return direct
    products = catalog.list_products(db)
    db.rollback()
    if request.image:
        return racket_advice.reply_to_image(request.question, request.image, products)
    if not direct and racket_advice.catalog_question_allowed(request.question):
        if lookup := (racket_advice.reply_with_assortment(request.question, products)
                      or racket_advice.reply_to_product_family(request.question, products)):
            return lookup
    detected_intent = chat_intent.classify(request.question)
    details = racket_advice.reply_with_product_details(
        request.question, products, request.previous_skus, detected_intent=detected_intent,
    )
    if details and (not studio or details.links or request.previous_skus):
        return details
    if direct:
        return direct
    if reply := racket_advice.reply_to_follow_up(
        request.question, request.previous_skus, products, detected_intent=detected_intent,
    ):
        return reply
    matches = racket_advice.retrieve(
        request.question, products, previous_skus=request.previous_skus, detected_intent=detected_intent,
    )
    return racket_advice.explain(request.question, matches)
