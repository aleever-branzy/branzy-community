# Mail subject/body templates (former MESSAGING_OPTIONS) live in
# locales/<code>.yml — see i18n_setup.py:render_mail().
#
# Short text for the change_action notification counter is rendered per
# receiver language from locales/*.yml (change_action.*) by
# counters.increment_changes_counters(). ChangesDbTable itself stores
# change_key and change_params.
CHANGE_ACTION_KEYS = ("change_column", "add_subscriber", "remove_subscriber", "add_role")
