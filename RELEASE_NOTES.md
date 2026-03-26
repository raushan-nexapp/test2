# NexappOS Frontend v1.2.0 — Release Notes
**Date:** 2026-03-09

## New Features

### High Availability UI
- New **HA Setup Wizard** for guided primary/backup configuration
- **HA Overview Tab** with real-time status monitoring
- **HA Managed Interfaces Tab** for interface failover management
- **HA Action Modals** for promote/demote/maintenance operations
- New composable `useHighAvailability` and TypeScript types
- Refactored `HaStatusCard` dashboard widget and `haStatus` Pinia store
- Improved **VRRP View** with better status display and controls

### Syslog Event Logs
- **Event Dashboard** with real-time event monitoring and threat scoring
- **Event Filter Bar** with severity, category, time range, and custom date filters
- **Event Log Settings** with retention, forwarding (TCP/TLS), and pruning controls
- **Security Report** view with threat score visualization
- **Event Detail** drawer/panel for inspecting individual events

### Packet Capture
- **Capture Config Form** with BPF filter builder and interface selection
- **Capture Status Panel** with live 2-second polling
- **Capture Files Table** with download, delete, and SCP copy actions
- **Quick Filter Bar** for common capture presets
- Moved to Monitoring → Network Diagnostics → Packet Capture

### SNMP & TACACS+ UI
- SNMPv3 password and encryption key fields with **masked input**
- Form validation for TACACS+ server address and shared secret
- SNMP settings saveable in disabled state without field validation
- Removed invalid `clientaddr` field from SNMPv2c configuration

## Security Fixes
- **Password masking** in API GET responses — passwords/keys return `********` instead of plaintext
- **Save-back protection** — masked placeholder values not written back to UCI
- **UCI input validation** (`is_valid_uci_name`, `is_valid_uci_value`) to prevent injection

## Bug Fixes
- Fixed syslog forwarding — disabling from UI now properly stops the service
- Fixed `CaptureFilesTable` return type (`string` → `BadgeKind`)
- Fixed `QuickFilterBar` null guard on filter lookup
- Added validations on syslog settings (max retention period, max event count)
- Fixed pagination in event log
- Fixed severity badge return type and date range checks
- Improved Ping/Traceroute monitoring view

## Build
- Vite 7.3.1, Vue 3.5, TypeScript 5.9
- Build passes clean with Node.js 22 (2,172 modules, 19.6s)
