# GatewayMap

A public web directory and interactive map of Amateur Radio gateway stations that link RF transceivers to external communication networks in Thailand.

## Language

**Gateway Station**:
An Amateur Radio station that bridges RF communication to one or more **Linked Networks**.
_Avoid_: Node, repeater, link station, point of interest

**Linked Network**:
An external voice or data network connected through a **Gateway Station**, such as EchoLink, AllStarLink, DMR, YSF, or D-STAR.
_Avoid_: External network, peer network, backend, system

**Callsign**:
The official Amateur Radio station identifier assigned to a **Gateway Station** or an operator (for example, `E25BA`).
_Avoid_: Station ID, code, handle

**Keeper**:
The licensed Amateur Radio operator responsible for maintaining a **Gateway Station**, identified by their personal **Callsign**.
_Avoid_: Owner, admin, caretaker, operator

**Channel**:
The assigned Amateur Radio channel designation and operating frequency used by a **Gateway Station** (for example, `V81 - 145.7625 MHz`).
_Avoid_: Frequency slot, band, freq

**CTCSS Tone**:
The sub-audible squelch tone required to access a **Gateway Station** over RF (for example, `77.0 Hz`).
_Avoid_: PL tone, squelch code, tone

**Grid Locator**:
The Maidenhead Grid Square coordinate representing the geographic location of a **Gateway Station** (for example, `OK09AT`).
_Avoid_: Grid square, QTH locator, locator code

**Signal Mode**:
The RF modulation or transmission format used by a **Gateway Station**, such as Analog Voice or Digital Voice, paired with its **Linked Network**.
_Avoid_: Mode string, modulation type, protocol

**Operational Status**:
The current operating state of a **Gateway Station** as recorded in the directory (for example, `Operation`), independent of its license expiration date.
_Avoid_: License status, active flag, online state

**Coverage Area**:
The geographic area intended to be served by a **Gateway Station** over RF.
_Avoid_: Service zone, footprint, radius

**Coverage Overlay**:
A georeferenced RF propagation image (such as a Radio Mobile export) rendered on top of the map for a **Gateway Station**.
_Avoid_: Coverage map, heatmap, ground overlay, RF image

**Administrator**:
A trusted operator with access to the system settings console to manage data connections, visibility rules, and **Coverage Overlays**.
_Avoid_: Admin, maintainer, superuser, keeper
