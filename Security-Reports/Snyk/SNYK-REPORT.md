# Snyk Security Scan Report – SafeBox

## 1. Overview

Snyk CLI was used to perform Software Composition Analysis (SCA) on the SafeBox backend project. The purpose of the scan was to identify known security vulnerabilities in third-party dependencies.

## 2. Initial Scan

- **Tool:** Snyk CLI
- **Target:** `package-lock.json`
- **Initial findings:** 32 vulnerabilities
- **Severity breakdown:** 0 Critical, 20 High, 11 Medium, and 1 Low.

The initial scan identified vulnerabilities in the project's dependency tree, including issues associated with the `bcrypt` dependency chain and other packages.

## 3. Remediation

Dependency updates and package management changes were performed to address the identified vulnerabilities.

The following packages were updated:

- `bcrypt`: updated from `5.1.1` to `6.0.0`.
- `express-rate-limit`: updated from `7.5.1` to `8.7.2`.

The updated dependencies were installed, and the backend was started successfully after the changes.

## 4. Final Scan

- **Scan date:** December 27, 2026
- **Project:** `safebox-backend`
- **Package manager:** npm
- **Target:** `package-lock.json`
- **Dependencies tested:** 120
- **Known vulnerabilities:** 0
- **Vulnerable paths:** 0
- **Open security issues:** 0

The final scan completed successfully and reported no known vulnerabilities in the tested dependency set.

## 5. Conclusion

The initial Snyk scan identified 32 dependency vulnerabilities. After updating the affected dependencies, the final scan reported zero known vulnerabilities across the 120 tested dependencies.

The initial and final scan results are retained as evidence of the security assessment and remediation process.

**Note:** A clean Snyk dependency scan does not guarantee that the entire application is free from security vulnerabilities. It only indicates that no known vulnerabilities were detected in the dependencies tested by this scan.

## 6. Evidence

The following evidence files are stored in `Security-Reports/Snyk/`:

- `SNYK-INITIAL-REPORT.txt` – Original Snyk scan results.
- `snyk-report.json` – Final Snyk scan results in JSON format.
- `SNYK-FINAL-SCAN.png` – Screenshot of the successful final scan.
- `SNYK-REPORT.md` – This report.