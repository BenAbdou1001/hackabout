"""tous les pays du monde, qui peut participer, details completes automatiquement"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "b7c1d2e3f4a5"
down_revision = "a0d5fbc62c34"
branch_labels = None
depends_on = None

COUNTRIES = {
    "africa": {
        "EH": "Sahara occidental", "RE": "La Réunion", "YT": "Mayotte", "SH": "Sainte-Hélène",
    },
    "middle_east": {
        "IL": "Israël",
    },
    "europe": {
        "AL": "Albanie", "AD": "Andorre", "AT": "Autriche", "AX": "Îles Åland",
        "BA": "Bosnie-Herzégovine", "BG": "Bulgarie", "BY": "Biélorussie", "CY": "Chypre",
        "CZ": "Tchéquie", "DK": "Danemark", "EE": "Estonie", "FI": "Finlande",
        "FO": "Îles Féroé", "GG": "Guernesey", "GI": "Gibraltar", "GR": "Grèce",
        "HR": "Croatie", "HU": "Hongrie", "IE": "Irlande", "IM": "Île de Man", "IS": "Islande",
        "JE": "Jersey", "LI": "Liechtenstein", "LT": "Lituanie", "LU": "Luxembourg",
        "LV": "Lettonie", "MC": "Monaco", "MD": "Moldavie", "ME": "Monténégro",
        "MK": "Macédoine du Nord", "MT": "Malte", "NO": "Norvège", "PL": "Pologne",
        "RO": "Roumanie", "RS": "Serbie", "RU": "Russie", "SI": "Slovénie", "SJ": "Svalbard",
        "SK": "Slovaquie", "SM": "Saint-Marin", "UA": "Ukraine", "VA": "Vatican",
        "XK": "Kosovo",
    },
    "americas": {
        "AG": "Antigua-et-Barbuda", "AI": "Anguilla", "AR": "Argentine", "AW": "Aruba",
        "BB": "Barbade", "BL": "Saint-Barthélemy", "BM": "Bermudes", "BO": "Bolivie",
        "BQ": "Bonaire", "BS": "Bahamas", "BZ": "Belize", "CL": "Chili", "CO": "Colombie",
        "CR": "Costa Rica", "CU": "Cuba", "CW": "Curaçao", "DM": "Dominique",
        "DO": "République dominicaine", "EC": "Équateur", "FK": "Îles Malouines",
        "GD": "Grenade", "GF": "Guyane française", "GL": "Groenland", "GP": "Guadeloupe",
        "GT": "Guatemala", "GY": "Guyana", "HN": "Honduras", "HT": "Haïti", "JM": "Jamaïque",
        "KN": "Saint-Christophe-et-Niévès", "KY": "Îles Caïmans", "LC": "Sainte-Lucie",
        "MF": "Saint-Martin", "MQ": "Martinique", "MS": "Montserrat", "MX": "Mexique",
        "NI": "Nicaragua", "PA": "Panama", "PE": "Pérou", "PM": "Saint-Pierre-et-Miquelon",
        "PR": "Porto Rico", "PY": "Paraguay", "SR": "Suriname", "SV": "Salvador",
        "SX": "Sint Maarten", "TC": "Îles Turques-et-Caïques", "TT": "Trinité-et-Tobago",
        "UY": "Uruguay", "VC": "Saint-Vincent-et-les-Grenadines", "VE": "Venezuela",
        "VG": "Îles Vierges britanniques", "VI": "Îles Vierges américaines",
    },
    "asia": {
        "AF": "Afghanistan", "AM": "Arménie", "AZ": "Azerbaïdjan", "BD": "Bangladesh",
        "BN": "Brunei", "BT": "Bhoutan", "CN": "Chine", "GE": "Géorgie", "HK": "Hong Kong",
        "ID": "Indonésie", "KG": "Kirghizistan", "KH": "Cambodge", "KP": "Corée du Nord",
        "KR": "Corée du Sud", "KZ": "Kazakhstan", "LA": "Laos", "LK": "Sri Lanka",
        "MM": "Myanmar", "MN": "Mongolie", "MO": "Macao", "MV": "Maldives", "MY": "Malaisie",
        "NP": "Népal", "PH": "Philippines", "PK": "Pakistan", "TH": "Thaïlande",
        "TJ": "Tadjikistan", "TL": "Timor oriental", "TM": "Turkménistan", "TW": "Taïwan",
        "UZ": "Ouzbékistan", "VN": "Vietnam", "IO": "Territoire britannique de l'océan Indien",
    },
    "oceania": {
        "AS": "Samoa américaines", "AU": "Australie", "CC": "Îles Cocos", "CK": "Îles Cook",
        "CX": "Île Christmas", "FJ": "Fidji", "FM": "Micronésie", "GU": "Guam",
        "KI": "Kiribati", "MH": "Îles Marshall", "MP": "Îles Mariannes du Nord",
        "NC": "Nouvelle-Calédonie", "NF": "Île Norfolk", "NR": "Nauru", "NU": "Niue",
        "NZ": "Nouvelle-Zélande", "PF": "Polynésie française",
        "PG": "Papouasie-Nouvelle-Guinée", "PN": "Îles Pitcairn", "PW": "Palaos",
        "SB": "Îles Salomon", "TK": "Tokelau", "TO": "Tonga", "TV": "Tuvalu", "VU": "Vanuatu",
        "WF": "Wallis et Futuna", "WS": "Samoa",
    },
}  # fmt: skip


def upgrade() -> None:
    op.bulk_insert(
        sa.table("countries", sa.column("code"), sa.column("name"), sa.column("region")),
        [
            {"code": code, "name": name, "region": region}
            for region, countries in COUNTRIES.items()
            for code, name in countries.items()
        ],
    )
    op.add_column("events", sa.Column("eligibility", sa.Text(), nullable=True))
    op.add_column("events", sa.Column("open_to_all", sa.Boolean(), nullable=True))
    op.add_column("events", sa.Column("ai_fields", postgresql.JSONB(), nullable=True))
    op.add_column(
        "events", sa.Column("details_checked_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("events", "details_checked_at")
    op.drop_column("events", "ai_fields")
    op.drop_column("events", "open_to_all")
    op.drop_column("events", "eligibility")
    codes = [code for countries in COUNTRIES.values() for code in countries]
    table = sa.table("countries", sa.column("code"))
    for name in ("events", "users", "sources", "organizers"):
        used = sa.table(name, sa.column("country_code"))
        op.execute(used.update().where(used.c.country_code.in_(codes)).values(country_code=None))
    op.execute(table.delete().where(table.c.code.in_(codes)))
