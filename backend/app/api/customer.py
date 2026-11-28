"""Who is asking. Until SIXT login exists, the browser sends a random id it keeps in local storage.

This only separates one browser's bookings from another's. It is not authentication: anyone with the
id can see those bookings. Production needs SIXT's customer login instead.
"""

from __future__ import annotations

import re

from fastapi import Header

from app.conversation.engine import EngineError

_ID = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def optional_customer(x_customer_id: str | None = Header(default=None)) -> str | None:
    if x_customer_id is None:
        return None
    if not _ID.match(x_customer_id):
        raise EngineError("invalid_customer_id", "X-Customer-Id must be 8-64 letters, digits or dashes.", 400)
    return x_customer_id


def required_customer(x_customer_id: str | None = Header(default=None)) -> str:
    cid = optional_customer(x_customer_id)
    if cid is None:
        raise EngineError("customer_required", "Send the X-Customer-Id header to see bookings.", 400)
    return cid
