'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      await query.addColumn('Users', 'username', { type: Sequelize.STRING(24) }, { transaction });
      await query.sequelize.query(
        'UPDATE "Users" SET "username" = \'user\' || "id"',
        { transaction }
      );
      await query.changeColumn('Users', 'username', {
        type: Sequelize.STRING(24),
        allowNull: false
      }, { transaction });
      await query.addConstraint('Users', {
        fields: ['username'],
        type: 'unique',
        name: 'users_username_unique',
        transaction
      });
    });
  },

  async down(query) {
    await query.removeColumn('Users', 'username');
  }
};
