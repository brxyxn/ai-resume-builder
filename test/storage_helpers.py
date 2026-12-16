PASSPHRASE = "example only sample passphrase"


def enable(t, jobs=True):
    t.click("#saved")
    t.check("#saveResume")
    if jobs:
        t.check("#saveJobs")
    t.fill("#pass", PASSPHRASE)
    t.fill("#repeat", PASSPHRASE)
    t.click("#enable")
    t.wait_for_selector("#modal", state="hidden")


def wait_saved(t):
    t.locator('#saved:text-is("Saved securely"), #saved:text-is("Résumé saved")').wait_for()


def unlock(t, password=PASSPHRASE):
    t.fill("#currentPass", password)
    t.click("#unlock")
    t.wait_for_selector("#modal", state="hidden")


def reopen(t):
    wait_saved(t)
    t.reload()
    unlock(t)
