from fastapi import APIRouter

from . import finance, inventory, invoices, reports, settings, tours, notifications, staff

router = APIRouter(tags=["Business Modules"])

router.include_router(settings.router)
router.include_router(finance.router)
router.include_router(invoices.router)
router.include_router(inventory.router)
router.include_router(tours.router)
router.include_router(notifications.router)
router.include_router(staff.router)
router.include_router(reports.router)
