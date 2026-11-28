"""Small, bilingual trip planner for the local, credential-free mode."""

import re
import unicodedata


def _words(text: str) -> str:
    return unicodedata.normalize("NFKD", text.casefold().replace("’", " ")).encode("ascii", "ignore").decode()


# Match a new trip type on the most recent turn before consulting older turns.
TRIPS = (
    (r"\b(ski\w*|snow|slopes|montagne|neige)\b",
     "an estate with winter tyres and room for your equipment",
     "un break avec des pneus hiver et de la place pour le matériel"),
    (r"\b(van|cargo|moving|demenagement|utilitaire)\b",
     "a cargo van with a low loading floor", "un utilitaire avec un seuil de chargement bas"),
    (r"\b(airport|aeroport|flight|vol|terminal)\b",
     "an estate with an easy-loading boot for the airport pickup",
     "un break avec un coffre facile à charger pour le trajet depuis l’aéroport"),
    (r"\b(family|famille|children|enfants|bebe)\b",
     "a roomy estate with rear-seat space for the family",
     "un break familial avec de la place sur la banquette arrière"),
    (r"\b(electric|electrique|ev)\b",
     "an electric car with enough range between your charging stops",
     "une voiture électrique dont l’autonomie correspond aux étapes de recharge"),
    (r"\b(business|work|affaires|travail)\b",
     "a comfortable saloon for the business trip", "une berline confortable pour ce déplacement professionnel"),
    (r"\b(city|ville|compact|compacte|parking)\b",
     "a compact car that is easy to park in town", "une compacte facile à garer en ville"),
)

PARTY = re.compile(r"\b([1-9]\d?)\s*(?:adults?|people|passengers?|travel(?:l)?ers?|persons?|personnes?|adultes?|passagers?)\b|\b(?:we are|there are|nous sommes|on est|nous serons)\s+([1-9]\d?)\b")
BAGS = re.compile(r"\b(\d{1,2})\s*(?:(?:large|small|grandes?|grosses?|petites?)\s+)?(?:bags?|suitcases?|valises?|bagages?)\b")


def interpret_answer(text: str, previous_reply: str) -> str:
    """Give a bare numeric reply its unit before saving the turn."""
    if re.fullmatch(r"[0-9]{1,2}", text.strip()):
        if "How many people" in previous_reply or "Combien de personnes" in previous_reply:
            return f"{text.strip()} people"
        if "many bags" in previous_reply or "combien de valises" in previous_reply:
            return f"{text.strip()} bags"
    return text


def recommend(messages: list[str]) -> str:
    turns = [_words(turn) for turn in reversed(messages)]
    french = any(re.search(r"\b(je|nous|on est|voudrais|voiture|aeroport|besoin|personnes?|bonjour|un|une|pour|valises?|bagages?)\b", t) for t in turns)
    request = turns[0]
    if re.search(r"\b(book|reserve|reserver|payer|prix|price|availability|disponibilite)\b", request):
        return ("Je peux vous aider à choisir une catégorie. Pour connaître le tarif, vérifier les disponibilités ou réserver, consultez sixt.fr avec vos dates et votre agence."
                if french else "I can help you choose a category. For live prices, availability or a booking, check sixt.com with your pickup location and dates.")

    category = next((fr if french else en for t in turns for pattern, en, fr in TRIPS if re.search(pattern, t)), None)
    party_match = next((m for t in turns if (m := PARTY.search(t))), None)
    bags_match = next((m for t in turns if (m := BAGS.search(t))), None)
    people = int(party_match.group(1) or party_match.group(2)) if party_match else None
    bags = int(bags_match.group(1)) if bags_match else None
    if people and people > 9:
        return ("Pour un groupe de cette taille, prévoyez plusieurs véhicules et vérifiez les places et les bagages pour chaque conducteur."
                if french else "A group that size will need multiple vehicles. Split the passengers and luggage between drivers before choosing the vehicle sizes.")
    if people and people > 5:
        category = (f"un minibus d’au moins {people} places" if french else f"a passenger van with at least {people} seats")
    elif bags is not None and bags >= 3 and category is None:
        category = "un break avec un grand coffre" if french else "an estate with a generous boot"
    if not category:
        return ("Quel trajet préparez-vous ? Par exemple, une prise en charge à l’aéroport, un séjour au ski ou un déplacement en ville."
                if french else "What kind of trip are you planning? An airport pickup, ski weekend or city stay would each suit a different car.")

    opening = f"Je vous conseille **{category}**." if french else f"I’d suggest **{category}**."
    if people is None:
        question = "Combien de personnes voyageront ?" if french else "How many people will be travelling?"
    elif bags is None:
        question = f"Pour {people} personne(s), combien de valises prévoyez-vous ?" if french else f"For {people} travelling, how many bags will you bring?"
    else:
        question = (f"Pour {people} personne(s) et {bags} bagage(s), vérifiez le nombre de places et le volume du coffre sur la fiche du véhicule de votre agence."
                    if french else f"For {people} travelling with {bags} bag(s), check the seat count and luggage capacity on the vehicle listing at your pickup branch.")
    return f"{opening}\n\n{question}"
