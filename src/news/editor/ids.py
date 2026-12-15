from secrets import choice


def new_story_id() -> str:
    return "".join(choice("0123456789abcdefghjkmnpqrstvwxyz") for _ in range(8))
