# Shortcuts. The live test rig is documented in docs/testing.md.
.PHONY: rig rig-doctor rig-smoke rig-stop

rig:
	scripts/rig/rig.sh up

rig-doctor:
	scripts/rig/rig.sh doctor

rig-smoke:
	scripts/rig/rig.sh smoke

rig-stop:
	scripts/rig/rig.sh stop
