"""Request bodies. Device uploads use extra='forbid' so raw data cannot sneak in."""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Role = Literal["family", "caregiver", "doctor"]
Language = Literal["en", "hi"]


class LoginIn(BaseModel):
    email: str
    password: str


class AcceptInviteIn(BaseModel):
    token: str
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = None


class ElderIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    age: Optional[int] = Field(default=None, ge=40, le=120)
    language: Language = "en"


class InviteIn(BaseModel):
    email: str
    role: Role


class ConsentIn(BaseModel):
    given: bool
    given_by_name: str = Field(min_length=1, max_length=80)
    relationship: str = Field(min_length=1, max_length=40)


class Reminder(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    kind: Literal["medicine", "meal", "checkin"]
    label: str = Field(min_length=1, max_length=40)
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    enabled: bool = True


class RemindersIn(BaseModel):
    reminders: List[Reminder] = Field(max_length=20)


class DeviceRegisterIn(BaseModel):
    device_id: str = Field(min_length=3, max_length=60)
    kind: Literal["band", "home"]
    elder_id: str


class HeartbeatIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    battery: Optional[int] = Field(default=None, ge=0, le=100)
    firmware: Optional[str] = Field(default=None, max_length=40)


class Reason(BaseModel):
    model_config = ConfigDict(extra="forbid")
    feature: str
    z: float
    text: str = Field(max_length=120)


class WeeklyResultIn(BaseModel):
    """One week's on-device result. Scores and reasons only; never raw events or audio."""

    model_config = ConfigDict(extra="forbid")
    week_index: int = Field(ge=0)
    week_start: int
    status: Literal["baseline", "scored"]
    signals: Optional[Dict[Literal["routine", "voice", "movement", "night"], Optional[float]]] = None
    overall: Optional[float] = None
    changed: bool = False
    flagged: bool = False
    reasons: List[Reason] = Field(default_factory=list, max_length=5)
    method: Optional[Literal["model", "rule"]] = None
    probability: Optional[float] = Field(default=None, ge=0, le=1)


class ResultsUploadIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    results: List[WeeklyResultIn] = Field(max_length=60)


class ReminderLogEntry(BaseModel):
    """One reminder as the home unit handled it. The answer and its timing only: no audio, no words."""

    model_config = ConfigDict(extra="forbid")
    reminder_id: str = Field(min_length=1, max_length=40)
    label: str = Field(min_length=1, max_length=40)
    kind: Literal["medicine", "meal", "checkin"]
    due: int = Field(ge=0)
    status: Literal["on_time", "late", "missed"]
    reply_s: Optional[float] = Field(default=None, ge=0, le=3600)
    method: Optional[Literal["button", "voice"]] = None
    answer: Optional[Literal["yes", "no"]] = None
    repeats: int = Field(default=0, ge=0, le=5)


class ReminderLogUploadIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entries: List[ReminderLogEntry] = Field(max_length=2000)


class VitalReading(BaseModel):
    model_config = ConfigDict(extra="forbid")
    time: int = Field(ge=0)
    hr: Optional[int] = Field(default=None, ge=25, le=230)
    spo2: Optional[int] = Field(default=None, ge=60, le=100)


class VitalsUploadIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    readings: List[VitalReading] = Field(max_length=5000)


class ElderProfileIn(BaseModel):
    """Partial update: only the fields sent are changed. An empty string clears a text field."""

    model_config = ConfigDict(extra="forbid")
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    age: Optional[int] = Field(default=None, ge=40, le=120)
    language: Optional[Language] = None
    city: Optional[str] = Field(default=None, max_length=60)
    doctor_name: Optional[str] = Field(default=None, max_length=80)
    doctor_phone: Optional[str] = Field(default=None, max_length=20)
    notes: Optional[str] = Field(default=None, max_length=500)


class MeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=20)


class AlertIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["fall", "sos"]
    time: int


class BaselineIn(BaseModel):
    weeks: List[Dict[str, Optional[float]]]


class ScoreIn(BaseModel):
    week: Dict[str, Optional[float]]
    baseline: dict
