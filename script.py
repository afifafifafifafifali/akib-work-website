
import subprocess
import time
import random

DOMAIN = "_minecraft._tcp.play.deadsmp.nx.kg"

DNS_SERVERS = {
    "Cloudflare": "1.1.1.1",
    "Google": "8.8.8.8",
}

MESSAGES = [
    "STAY CALM. DNS IS NOT A RACING GAME.",
    "THE SERVER HAS NOT DISAPPEARED. TAKE A BREATH.",
    "STOP PANICKING. PACKETS DO NOT TRAVEL FASTER BECAUSE YOU SCREAM.",
    "YOUR SERVER IS PROBABLY FINE. LET DNS DO ITS JOB.",
    "WARNING: EXCESSIVE PANICKING DETECTED.",
    "PLEASE REMAIN SEATED. THE DNS COUNCIL IS INVESTIGATING.",
    "DO NOT TOUCH THE DNS RECORDS. STEP AWAY FROM THE DASHBOARD.",
    "CALM DOWN, SOLDIER. WE ARE NOT LOSING THE SERVER TODAY.",
]

def check_dns(server):
    try:
        result = subprocess.run(
            ["dig", f"@{server}", DOMAIN, "SRV", "+short"],
            capture_output=True,
            text=True,
            timeout=5
        )
        return result.stdout.strip()
    except Exception:
        return ""

print("=" * 60)
print("       DEADSMP DNS EMERGENCY CONTROL CENTER")
print("=" * 60)

print("\nSERVER: play.deadsmp.nx.kg")
print("TARGET: budget1.arvyds.cloud")
print("PORT:   3025")
print("\nInitializing DNS surveillance...\n")

while True:
    print("-" * 60)

    working = 0

    for name, server in DNS_SERVERS.items():
        answer = check_dns(server)

        if answer and "budget1.arvyds.cloud" in answer:
            print(f"[ONLINE] {name}: {answer}")
            working += 1
        else:
            print(f"[WAITING] {name}: No valid SRV response")

    if working == len(DNS_SERVERS):
        print("\n[SUCCESS] ALL DNS RESOLVERS REPORT SUCCESS!")
        print("DNS IS WORKING. GO PLAY MINECRAFT!")
        break

    print("\n" + random.choice(MESSAGES))
    print("Next check in 30 seconds...")
    time.sleep(30)
