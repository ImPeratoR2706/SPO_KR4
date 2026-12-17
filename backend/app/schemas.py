from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    email: str
    password: str


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=6, max_length=128)


class DemoLoginIn(BaseModel):
    role: str = "resident"


class StatePatch(BaseModel):
    state: Dict[str, Any]


class BulkIn(BaseModel):
    target: Dict[str, Any]
    state: Dict[str, Any]


class AutomationIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    time: str
    target: Dict[str, Any]
    state: Dict[str, Any]


class AutomationToggle(BaseModel):
    enabled: bool


class UserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=6, max_length=128)
    role: str = "resident"


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


class DeviceCreate(BaseModel):
    room_id: int
    name: str = Field(min_length=1, max_length=80)
    type: str
    power_w: int = Field(default=0, ge=0, le=10000)
    rgb: bool = False


class DeviceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    room_id: Optional[int] = None
    power_w: Optional[int] = Field(default=None, ge=0, le=10000)
    is_online: Optional[bool] = None


class RoomUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class CommandIn(BaseModel):
    text: str = Field(min_length=1, max_length=300)


class TariffIn(BaseModel):
    tariff: float = Field(gt=0, le=100)
    daily_kwh: Optional[float] = Field(default=None, gt=0, le=500)


class PlanRoom(BaseModel):
    id: int
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    icon: Optional[str] = None
    plan_x: int
    plan_y: int
    plan_w: int
    plan_h: int


class PlanDevice(BaseModel):
    id: int
    room_id: int
    plan_x: Optional[int] = None
    plan_y: Optional[int] = None


class PlanIn(BaseModel):
    rooms: List[PlanRoom]
    devices: List[PlanDevice] = []


class RoomCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    icon: str = "room"
    plan_x: Optional[int] = None
    plan_y: Optional[int] = None
    plan_w: int = 300
    plan_h: int = 250
