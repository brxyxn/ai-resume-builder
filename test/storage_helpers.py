PASSPHRASE = "example only sample passphrase"


def enable(t, jobs=True):
    t.click("#preferences")
    t.click("#storage")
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


def start_blank(t):
    t.click("#scratch")
    for _ in range(3):
        t.click("#setupNext")
    t.wait_for_selector("#preferences")


def load_fixture(t):
    # Open a populated, encrypted workspace independently of the demo.
    t.evaluate("""async password => {
        const {example} = await import('./resume.js');
        const {newLibrary, saveLibrary} = await import('./library.js');
        const {derive, seal, vaultKey} = await import('./vault.js');
        localStorage.setItem(vaultKey, await seal(await derive(password), saveLibrary(newLibrary(example),true)));
    }""", PASSPHRASE)
    t.reload()
    unlock(t)
