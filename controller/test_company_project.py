import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from unittest.mock import patch
from controller.company_project import parse_chat_request, run_project_audit, READY, check_branch, format_comment
from controller import seo_worker, health_worker

SITES = {"sites": [{"id": "sample", "repository": "owner/repo", "branch": "main",
                    "live_url": "https://example.com/", "enabled": True, "authorized": True}]}


def success(*args):
    return True, "Verified evidence"


def seo(task, sites):
    return seo_worker.execute_task(task, sites, success, success)


def qa(task, sites):
    return health_worker.execute_task(task, sites, success)


class CompanyProjectTests(unittest.TestCase):
    def run_audit(self, **kwargs):
        return run_project_audit("sample", SITES, "test-run",
                                 **({"repo_fn": success, "branch_fn": success, "seo_fn": seo, "qa_fn": qa} | kwargs))

    def test_three_team_evidence_and_no_release(self):
        result = self.run_audit()
        self.assertEqual(result["state"], READY)
        self.assertEqual(len(result["stages"]), 3)
        self.assertFalse(result["project_completed"])
        self.assertFalse(result["automatic_deploy"])
        self.assertIn("same implementation", format_comment(result))

    def test_unauthorized_site_never_executes(self):
        with self.assertRaises(ValueError):
            run_project_audit("unknown", SITES, "test-run", self.fail)

    def test_repository_failure_blocks_gate(self):
        result = self.run_audit(repo_fn=lambda repo: (False, "Timeout"))
        self.assertEqual(result["state"], "VERIFYING")
        self.assertEqual(result["stages"][1]["state"], READY)

    def test_missing_worker_evidence_blocks_gate(self):
        result = self.run_audit(seo_fn=lambda *args: {"state": READY})
        self.assertEqual(result["state"], "VERIFYING")

    def test_worker_exception_blocks_gate(self):
        def fail(*args):
            raise RuntimeError("failure")
        self.assertEqual(self.run_audit(qa_fn=fail)["state"], "VERIFYING")

    def test_exact_request_not_previous_context(self):
        body = "Request\nActive site: Sample (sample)\n\nLATEST USER INSTRUCTION — this is the only request to answer or act on now:\n"
        self.assertEqual(parse_chat_request(body + "/project-audit"), "sample")
        with self.assertRaises(ValueError):
            parse_chat_request(body + "project audit and deploy")

    def test_seo_and_qa_run_against_real_http_fixture(self):
        class Site(BaseHTTPRequestHandler):
            def do_GET(self):
                root = f"http://127.0.0.1:{self.server.server_port}/"
                endpoints = {
                    "/": ("text/html", f'<html><head><title>Fixture</title><meta name="description" content="Project fixture"><link rel="canonical" href="{root}"><meta name="robots" content="index, follow"></head><body>Ready</body></html>'),
                    "/robots.txt": ("text/plain", f"User-agent: *\nAllow: /\nSitemap: {root}sitemap.xml"),
                    "/sitemap.xml": ("application/xml", f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{root}</loc></url></urlset>'),
                }
                if self.path not in endpoints:
                    self.send_error(404)
                    return
                mime, body = endpoints[self.path]
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.end_headers()
                self.wfile.write(body.encode())
            def log_message(self, *args):
                pass
        server = ThreadingHTTPServer(("127.0.0.1", 0), Site)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            sites = {"sites": [dict(SITES["sites"][0], live_url=f"http://127.0.0.1:{server.server_port}/")]}
            result = run_project_audit("sample", sites, "http-fixture", success, success)
            self.assertEqual(result["state"], READY, result)
            self.assertIn("HTTP 200", str(result["stages"][1]))
            self.assertIn("HTTP 200", str(result["stages"][2]))
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

    @patch("controller.company_project.http_json")
    def test_branch_requires_commit(self, request):
        request.return_value = (200, b'{"name":"main","commit":{"sha":"bad"}}')
        self.assertFalse(check_branch("owner/repo", "main")[0])
        request.return_value = (200, ('{"name":"main","commit":{"sha":"' + "a" * 40 + '"}}').encode())
        self.assertTrue(check_branch("owner/repo", "main")[0])


if __name__ == "__main__":
    unittest.main()
