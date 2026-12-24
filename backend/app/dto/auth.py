import uuid
from datetime import datetime
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
)

Email = Annotated[EmailStr, AfterValidator(str.lower)]
Password = Annotated[str, Field(min_length=8, max_length=128)]
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Country = Annotated[str, Field(pattern="^[A-Z]{2}$")]


class RegisterIn(BaseModel):
    email: Email
    password: Password
    full_name: FullName
    country_code: Country | None = None


class LoginIn(BaseModel):
    email: Email
    password: str = Field(max_length=128)


class ProfilePatch(BaseModel):
    full_name: FullName = ""
    country_code: Country | None = None


class PasswordChange(BaseModel):
    current_password: str | None = Field(None, max_length=128)
    new_password: Password


class EmailIn(BaseModel):
    email: Email


class TokenIn(BaseModel):
    token: str = Field(max_length=2000)


class PasswordReset(TokenIn):
    new_password: Password


class AccountDeletion(BaseModel):
    password: str | None = Field(None, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    country_code: str | None
    email_verified: bool
    created_at: datetime
