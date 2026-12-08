import os
from decimal import Decimal


def decimal_env(nombre, por_defecto):
    try:
        return Decimal(os.getenv(nombre, por_defecto))
    except (TypeError, ValueError, ArithmeticError):
        return Decimal(por_defecto)


def float_env(nombre, por_defecto):
    try:
        return float(os.getenv(nombre, str(por_defecto)))
    except (TypeError, ValueError):
        return por_defecto
