"""countries in English and subregions, readable addresses, number of places"""

import re
import unicodedata

import sqlalchemy as sa

from alembic import op

revision = "d9e3f4a5b6c7"
down_revision = "c8d2e3f4a5b6"
branch_labels = None
depends_on = None

COUNTRIES = {
    "North Africa": {
        "DZ": "Algeria", "EG": "Egypt", "LY": "Libya", "MA": "Morocco", "TN": "Tunisia",
        "SD": "Sudan", "EH": "Western Sahara",
    },
    "West Africa": {
        "BJ": "Benin", "BF": "Burkina Faso", "CV": "Cape Verde", "CI": "Ivory Coast",
        "GM": "Gambia", "GH": "Ghana", "GN": "Guinea", "GW": "Guinea-Bissau", "LR": "Liberia",
        "ML": "Mali", "MR": "Mauritania", "NE": "Niger", "NG": "Nigeria", "SH": "Saint Helena",
        "SN": "Senegal", "SL": "Sierra Leone", "TG": "Togo",
    },
    "Central Africa": {
        "AO": "Angola", "CM": "Cameroon", "CF": "Central African Republic", "TD": "Chad",
        "CG": "Congo", "CD": "DR Congo", "GQ": "Equatorial Guinea", "GA": "Gabon",
        "ST": "Sao Tome and Principe",
    },
    "East Africa": {
        "BI": "Burundi", "KM": "Comoros", "DJ": "Djibouti", "ER": "Eritrea", "ET": "Ethiopia",
        "KE": "Kenya", "MG": "Madagascar", "MW": "Malawi", "MU": "Mauritius", "YT": "Mayotte",
        "MZ": "Mozambique", "RE": "Réunion", "RW": "Rwanda", "SC": "Seychelles",
        "SO": "Somalia", "SS": "South Sudan", "TZ": "Tanzania", "UG": "Uganda", "ZM": "Zambia",
        "ZW": "Zimbabwe",
    },
    "Southern Africa": {
        "BW": "Botswana", "SZ": "Eswatini", "LS": "Lesotho", "NA": "Namibia",
        "ZA": "South Africa",
    },
    "Middle East": {
        "BH": "Bahrain", "IR": "Iran", "IQ": "Iraq", "JO": "Jordan", "KW": "Kuwait",
        "LB": "Lebanon", "OM": "Oman", "PS": "Palestine", "QA": "Qatar", "SA": "Saudi Arabia",
        "SY": "Syria", "TR": "Turkey", "AE": "United Arab Emirates", "YE": "Yemen",
        "IL": "Israel",
    },
    "Western Europe": {
        "AT": "Austria", "BE": "Belgium", "FR": "France", "DE": "Germany",
        "LI": "Liechtenstein", "LU": "Luxembourg", "MC": "Monaco", "NL": "Netherlands",
        "CH": "Switzerland",
    },
    "Northern Europe": {
        "AX": "Åland Islands", "DK": "Denmark", "EE": "Estonia", "FO": "Faroe Islands",
        "FI": "Finland", "GG": "Guernsey", "IS": "Iceland", "IE": "Ireland",
        "IM": "Isle of Man", "JE": "Jersey", "LV": "Latvia", "LT": "Lithuania", "NO": "Norway",
        "SJ": "Svalbard", "SE": "Sweden", "GB": "United Kingdom",
    },
    "Southern Europe": {
        "AL": "Albania", "AD": "Andorra", "BA": "Bosnia and Herzegovina", "HR": "Croatia",
        "GI": "Gibraltar", "GR": "Greece", "VA": "Vatican City", "IT": "Italy", "MT": "Malta",
        "ME": "Montenegro", "MK": "North Macedonia", "PT": "Portugal", "SM": "San Marino",
        "RS": "Serbia", "SI": "Slovenia", "ES": "Spain", "XK": "Kosovo", "CY": "Cyprus",
    },
    "Eastern Europe": {
        "BY": "Belarus", "BG": "Bulgaria", "CZ": "Czechia", "HU": "Hungary", "PL": "Poland",
        "MD": "Moldova", "RO": "Romania", "RU": "Russia", "SK": "Slovakia", "UA": "Ukraine",
    },
    "North America": {
        "US": "United States", "CA": "Canada", "BM": "Bermuda", "GL": "Greenland",
        "PM": "Saint Pierre and Miquelon", "MX": "Mexico",
    },
    "Central America": {
        "BZ": "Belize", "CR": "Costa Rica", "SV": "El Salvador", "GT": "Guatemala",
        "HN": "Honduras", "NI": "Nicaragua", "PA": "Panama",
    },
    "Caribbean": {
        "AG": "Antigua and Barbuda", "AI": "Anguilla", "AW": "Aruba", "BB": "Barbados",
        "BL": "Saint Barthélemy", "BQ": "Bonaire", "BS": "Bahamas", "CU": "Cuba",
        "CW": "Curaçao", "DM": "Dominica", "DO": "Dominican Republic", "GD": "Grenada",
        "GP": "Guadeloupe", "HT": "Haiti", "JM": "Jamaica", "KN": "Saint Kitts and Nevis",
        "KY": "Cayman Islands", "LC": "Saint Lucia", "MF": "Saint Martin", "MQ": "Martinique",
        "MS": "Montserrat", "PR": "Puerto Rico", "SX": "Sint Maarten",
        "TC": "Turks and Caicos Islands", "TT": "Trinidad and Tobago",
        "VC": "Saint Vincent and the Grenadines", "VG": "British Virgin Islands",
        "VI": "U.S. Virgin Islands",
    },
    "South America": {
        "AR": "Argentina", "BO": "Bolivia", "BR": "Brazil", "CL": "Chile", "CO": "Colombia",
        "EC": "Ecuador", "FK": "Falkland Islands", "GF": "French Guiana", "GY": "Guyana",
        "PE": "Peru", "PY": "Paraguay", "SR": "Suriname", "UY": "Uruguay", "VE": "Venezuela",
    },
    "Central Asia": {
        "KZ": "Kazakhstan", "KG": "Kyrgyzstan", "TJ": "Tajikistan", "TM": "Turkmenistan",
        "UZ": "Uzbekistan",
    },
    "East Asia": {
        "CN": "China", "HK": "Hong Kong", "JP": "Japan", "KP": "North Korea",
        "KR": "South Korea", "MN": "Mongolia", "MO": "Macao", "TW": "Taiwan",
    },
    "Southeast Asia": {
        "BN": "Brunei", "KH": "Cambodia", "ID": "Indonesia", "LA": "Laos", "MY": "Malaysia",
        "MM": "Myanmar", "PH": "Philippines", "SG": "Singapore", "TH": "Thailand",
        "TL": "Timor-Leste", "VN": "Vietnam",
    },
    "South Asia": {
        "AF": "Afghanistan", "BD": "Bangladesh", "BT": "Bhutan", "IN": "India",
        "IO": "British Indian Ocean Territory", "LK": "Sri Lanka", "MV": "Maldives",
        "NP": "Nepal", "PK": "Pakistan",
    },
    "Caucasus": {
        "AM": "Armenia", "AZ": "Azerbaijan", "GE": "Georgia",
    },
    "Oceania": {
        "AS": "American Samoa", "AU": "Australia", "CC": "Cocos Islands", "CK": "Cook Islands",
        "CX": "Christmas Island", "FJ": "Fiji", "FM": "Micronesia", "GU": "Guam",
        "KI": "Kiribati", "MH": "Marshall Islands", "MP": "Northern Mariana Islands",
        "NC": "New Caledonia", "NF": "Norfolk Island", "NR": "Nauru", "NU": "Niue",
        "NZ": "New Zealand", "PF": "French Polynesia", "PG": "Papua New Guinea",
        "PN": "Pitcairn", "PW": "Palau", "SB": "Solomon Islands", "TK": "Tokelau",
        "TO": "Tonga", "TV": "Tuvalu", "VU": "Vanuatu", "WF": "Wallis and Futuna",
        "WS": "Samoa",
    },
}  # fmt: skip


def _slug(title: str, id_) -> str:
    text = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    return f"{re.sub(r'[^a-z0-9]+', '-', text)[:80].strip('-') or 'event'}-{id_.hex[-6:]}"


def upgrade() -> None:
    op.add_column("countries", sa.Column("name_fr", sa.String(100), nullable=True))
    op.add_column("countries", sa.Column("subregion", sa.String(30), nullable=True))
    op.execute("UPDATE countries SET name_fr = name")
    countries = sa.table("countries", sa.column("code"), sa.column("name"), sa.column("subregion"))
    for subregion, names in COUNTRIES.items():
        for code, name in names.items():
            op.execute(
                countries.update()
                .where(countries.c.code == code)
                .values(name=name, subregion=subregion)
            )
    op.alter_column("countries", "name_fr", nullable=False)
    op.alter_column("countries", "subregion", nullable=False)

    op.add_column("events", sa.Column("capacity", sa.Integer(), nullable=True))
    op.add_column("events", sa.Column("slug", sa.String(100), nullable=True))
    events = sa.table("events", sa.column("id", sa.Uuid()), sa.column("title"), sa.column("slug"))
    connection = op.get_bind()
    for id_, title in connection.execute(sa.select(events.c.id, events.c.title)).all():
        connection.execute(events.update().where(events.c.id == id_).values(slug=_slug(title, id_)))
    op.alter_column("events", "slug", nullable=False)
    op.create_index("ix_events_slug", "events", ["slug"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_events_slug", "events")
    op.drop_column("events", "slug")
    op.drop_column("events", "capacity")
    op.execute("UPDATE countries SET name = name_fr")
    op.drop_column("countries", "subregion")
    op.drop_column("countries", "name_fr")
