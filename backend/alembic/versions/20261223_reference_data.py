"""default countries and tags"""

import sqlalchemy as sa

from alembic import op

revision = "a10000000001"
down_revision = "c2e973b8b06a"
branch_labels = None
depends_on = None

COUNTRIES = {
    "africa": {
        "DZ": "Algérie", "AO": "Angola", "BJ": "Bénin", "BW": "Botswana", "BF": "Burkina Faso",
        "BI": "Burundi", "CV": "Cap-Vert", "CM": "Cameroun", "CF": "République centrafricaine",
        "TD": "Tchad", "KM": "Comores", "CG": "Congo", "CD": "République démocratique du Congo",
        "CI": "Côte d'Ivoire", "DJ": "Djibouti", "EG": "Égypte", "GQ": "Guinée équatoriale",
        "ER": "Érythrée", "SZ": "Eswatini", "ET": "Éthiopie", "GA": "Gabon", "GM": "Gambie",
        "GH": "Ghana", "GN": "Guinée", "GW": "Guinée-Bissau", "KE": "Kenya", "LS": "Lesotho",
        "LR": "Liberia", "LY": "Libye", "MG": "Madagascar", "MW": "Malawi", "ML": "Mali",
        "MR": "Mauritanie", "MU": "Maurice", "MA": "Maroc", "MZ": "Mozambique", "NA": "Namibie",
        "NE": "Niger", "NG": "Nigeria", "RW": "Rwanda", "ST": "Sao Tomé-et-Principe",
        "SN": "Sénégal", "SC": "Seychelles", "SL": "Sierra Leone", "SO": "Somalie",
        "ZA": "Afrique du Sud", "SS": "Soudan du Sud", "SD": "Soudan", "TZ": "Tanzanie",
        "TG": "Togo", "TN": "Tunisie", "UG": "Ouganda", "ZM": "Zambie", "ZW": "Zimbabwe",
    },
    "middle_east": {
        "BH": "Bahreïn", "IR": "Iran", "IQ": "Irak", "JO": "Jordanie", "KW": "Koweït",
        "LB": "Liban", "OM": "Oman", "PS": "Palestine", "QA": "Qatar", "SA": "Arabie saoudite",
        "SY": "Syrie", "TR": "Turquie", "AE": "Émirats arabes unis", "YE": "Yémen",
    },
    "europe": {
        "BE": "Belgique", "CH": "Suisse", "DE": "Allemagne", "ES": "Espagne", "FR": "France",
        "GB": "Royaume-Uni", "IT": "Italie", "NL": "Pays-Bas", "PT": "Portugal", "SE": "Suède",
    },
    "americas": {"BR": "Brésil", "CA": "Canada", "US": "États-Unis"},
    "asia": {"IN": "Inde", "JP": "Japon", "SG": "Singapour"},
}  # fmt: skip

TAGS = {
    "ai": "AI", "web": "Web", "mobile": "Mobile", "cloud": "Cloud", "security": "Security",
    "data": "Data", "devops": "DevOps", "blockchain": "Blockchain", "iot": "IoT",
    "game-dev": "Game Dev",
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
    op.bulk_insert(
        sa.table("tags", sa.column("slug"), sa.column("name")),
        [{"slug": slug, "name": name} for slug, name in TAGS.items()],
    )


def downgrade() -> None:
    op.execute("DELETE FROM event_tags")
    op.execute("DELETE FROM events")
    op.execute("DELETE FROM tags")
    op.execute("DELETE FROM countries")
