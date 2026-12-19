from __future__ import annotations

from backend.rules_engine import (
    build_confirmed_policy_context,
    run_deterministic_checks,
    run_targeted_recheck,
)
from tests.test_rules_engine import _build_clean_claim_docs, _make_doc


def test_targeted_recheck_clears_pharmacy_receipt_flag_only_when_valid_and_preserves_unaffected() -> None:
    docs = [d for d in _build_clean_claim_docs() if d["original_filename"] != "07_preceipt.jpg"]
    docs[3]["confirmed_extraction"]["total_amount"]["value"] = 25000.0
    docs[4]["confirmed_extraction"]["paid_amount"]["value"] = 25000.0

    initial = run_deterministic_checks(docs)
    initial_ids = {f.id for f in initial.flags}
    assert "pharm_no_receipt_smp_ph_7721" in initial_ids
    assert "sum_mismatch_04_hbill_pdf" in initial_ids

    wrong_receipt = _make_doc(
        "r_wrong",
        "receipt",
        "wrong_receipt.jpg",
        receipt_no="WRONG-1",
        linked_bill_no="OTHER-BILL-999",
        paid=150.0,
    )
    after_wrong, domains_a = run_targeted_recheck(
        [*docs, wrong_receipt], "receipt", initial
    )
    assert "Payment Receipt Matching" in domains_a
    assert "pharm_no_receipt_smp_ph_7721" in {f.id for f in after_wrong.flags}
    assert "sum_mismatch_04_hbill_pdf" in {f.id for f in after_wrong.flags}

    valid_receipt = _make_doc(
        "r_valid",
        "receipt",
        "valid_pharm_receipt.jpg",
        receipt_no="SMP-RCPT-3309",
        linked_bill_no="SMP-PH-7721",
        paid=780.0,
    )
    after_valid, _ = run_targeted_recheck(
        [*docs, valid_receipt], "receipt", initial
    )
    valid_ids = {f.id for f in after_valid.flags}
    assert "pharm_no_receipt_smp_ph_7721" not in valid_ids
    assert "sum_mismatch_04_hbill_pdf" in valid_ids


def test_build_confirmed_policy_context_excludes_unconfirmed_and_policy_docs() -> None:
    docs = _build_clean_claim_docs()
    docs[2]["status"] = "extracted"
    docs[2]["confirmed_extraction"] = None

    ctx = build_confirmed_policy_context(docs)
    included_files = {d["source_file"] for d in ctx["confirmed_claim_documents"]}
    assert "01_policy.pdf" not in included_files
    assert "03_rx.png" not in included_files
    assert "04_hbill.pdf" in included_files
    assert "06_pbill.pdf" in included_files
